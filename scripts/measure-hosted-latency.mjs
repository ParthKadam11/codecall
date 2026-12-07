#!/usr/bin/env node
/**
 * Measure hosted turn latency on a live CodeCall server.
 *
 * Opens one voice session, sends N short text prompts (same post-endpoint
 * pipeline as Deepgram onFinal → LLM → Cartesia), records timing events.
 *
 * SLA clock: timing.tTtsFirstMs (server) ≈ utterance start → first TTS audio.
 */
import { randomUUID } from "node:crypto";

const base = (
  process.env.CODECALL_MEASURE_BASE ?? "https://codecall.parthkadam.tech"
).replace(/\/$/, "");
const rounds = Number(process.env.CODECALL_MEASURE_ROUNDS ?? 8);
const repoId = process.env.CODECALL_MEASURE_REPO_ID ?? "sindresorhus/is";
const prompts = [
  "Say hello in one short spoken sentence. Do not use tools.",
  "In one short sentence, what are you? Do not use tools.",
  "Reply with one short sentence only: ready when you are.",
  "Give a one-sentence greeting. No tools.",
  "One short sentence: confirm you can hear me.",
  "Answer in one short sentence: all good.",
  "Say only this sentence: listening now.",
  "One short sentence about talking to code. No tools.",
  "Briefly say you are ready. One sentence.",
  "One sentence: standing by.",
];

function wsUrl() {
  const u = new URL(base);
  u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
  u.pathname = "/ws/session";
  u.search = "";
  return u.toString();
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[idx] ?? null;
}

function summarize(label, values) {
  const sorted = values.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  return {
    label,
    n: sorted.length,
    min: sorted[0] ?? null,
    p50: percentile(sorted, 50),
    p90: percentile(sorted, 90),
    max: sorted.length ? sorted[sorted.length - 1] : null,
    mean: sorted.length
      ? Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length)
      : null,
    samplesMs: sorted,
  };
}

async function ensureRepo() {
  const res = await fetch(`${base}/api/repos`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: `https://github.com/${repoId}` }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`index failed HTTP ${res.status}: ${JSON.stringify(body)}`);
  }
  return body.repoId ?? repoId;
}

async function measureSession(indexedRepoId) {
  const samples = [];
  const errors = [];
  let path = null;
  let providers = null;

  await new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl());
    let listening = false;
    let pending = null;
    let i = 0;
    let settled = false;

    const done = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      try {
        ws.send(JSON.stringify({ type: "end_call" }));
      } catch {
        /* ignore */
      }
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      if (err) reject(err);
      else resolve();
    };

    const hardTimer = setTimeout(
      () => done(new Error("session timeout")),
      180_000,
    );

    const sendNext = () => {
      if (i >= rounds) {
        done();
        return;
      }
      const prompt = prompts[i % prompts.length];
      const clientT0 = Date.now();
      pending = {
        i,
        prompt,
        clientT0,
        firstAudioMs: undefined,
        timing: undefined,
      };
      ws.send(
        JSON.stringify({
          type: "text_message",
          text: prompt,
          repoId: indexedRepoId,
        }),
      );
      i += 1;
    };

    ws.addEventListener("open", () => {
      ws.send(
        JSON.stringify({
          type: "start_call",
          repoId: indexedRepoId,
          mode: "voice",
        }),
      );
    });

    ws.addEventListener("message", (msg) => {
      let parsed;
      try {
        parsed = JSON.parse(String(msg.data));
      } catch {
        return;
      }

      if (parsed.type === "providers") {
        path = parsed.path;
        providers = {
          path: parsed.path,
          stt: parsed.stt,
          tts: parsed.tts,
          llm: parsed.llm,
          llmModel: parsed.llmModel,
        };
      }

      if (parsed.type === "error") {
        const err = `${parsed.code}: ${parsed.message}`;
        if (
          [
            "stt_connect_failed",
            "stt_stub",
            "tts_stub",
            "llm_credentials",
            "voice_unavailable",
            "auth_failed",
          ].includes(parsed.code)
        ) {
          done(new Error(err));
          return;
        }
        // Recoverable BYOK notices / tool_schema etc. — keep going.
        if (pending) pending.notice = err;
      }

      if (parsed.type === "state" && parsed.state === "listening" && !listening) {
        listening = true;
        sendNext();
        return;
      }

      if (!pending) return;

      if (parsed.type === "audio" && pending.firstAudioMs == null) {
        pending.firstAudioMs = Date.now() - pending.clientT0;
      }

      if (parsed.type === "timing") {
        pending.timing = parsed.timing;
        samples.push({ ...pending });
        pending = null;
        // Small gap so Cartesia/Groq settle between turns.
        setTimeout(sendNext, 400);
      }
    });

    ws.addEventListener("error", () => {
      done(new Error("ws error"));
    });
    ws.addEventListener("close", () => {
      if (!settled && samples.length === 0) {
        done(new Error("ws closed before samples"));
      } else if (!settled) {
        done();
      }
    });
  });

  return { samples, errors, path, providers };
}

/** Lower-bound streaming floor: Groq first token + Cartesia first audio (local keys). */
async function measureStreamingFloor(roundsFloor = 5) {
  const groqKey = process.env.GROQ_API_KEY ?? "";
  const cartesiaKey = process.env.CARTESIA_API_KEY ?? "";
  const voiceId = process.env.CARTESIA_VOICE_ID ?? "";
  const model = process.env.LLM_MODEL ?? "openai/gpt-oss-20b";
  if (!groqKey || !cartesiaKey || !voiceId) {
    return {
      skipped: true,
      reason: "Missing GROQ_API_KEY / CARTESIA_API_KEY / CARTESIA_VOICE_ID in env",
    };
  }

  const samples = [];
  for (let i = 0; i < roundsFloor; i++) {
    const prompt = prompts[i % prompts.length];
    const t0 = Date.now();
    let tLlmFirstMs;
    let tTtsFirstMs;

    const llmRes = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${groqKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model,
          stream: true,
          max_tokens: 60,
          messages: [
            {
              role: "system",
              content:
                "Reply in one short spoken sentence. No markdown. No tools.",
            },
            { role: "user", content: prompt },
          ],
        }),
      },
    );
    if (!llmRes.ok || !llmRes.body) {
      samples.push({
        ok: false,
        error: `groq HTTP ${llmRes.status}`,
      });
      continue;
    }

    let reply = "";
    const reader = llmRes.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const parts = buf.split("\n");
      buf = parts.pop() ?? "";
      for (const line of parts) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const json = JSON.parse(data);
          const delta = json.choices?.[0]?.delta?.content;
          if (delta) {
            if (tLlmFirstMs == null) tLlmFirstMs = Date.now() - t0;
            reply += delta;
          }
        } catch {
          /* ignore */
        }
      }
    }

    const spoken = (reply.trim() || "Ready.").slice(0, 160);
    const ttsRes = await fetch("https://api.cartesia.ai/tts/bytes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-API-Key": cartesiaKey,
        "Cartesia-Version": "2025-04-16",
      },
      body: JSON.stringify({
        model_id: process.env.CARTESIA_MODEL ?? "sonic-latest",
        transcript: spoken,
        voice: { mode: "id", id: voiceId },
        output_format: {
          container: "raw",
          encoding: "pcm_s16le",
          sample_rate: 16000,
        },
        language: "en",
      }),
    });
    if (!ttsRes.ok || !ttsRes.body) {
      samples.push({
        ok: false,
        error: `cartesia HTTP ${ttsRes.status}`,
        tLlmFirstMs,
      });
      continue;
    }
    const ttsReader = ttsRes.body.getReader();
    while (true) {
      const { done, value } = await ttsReader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        tTtsFirstMs = Date.now() - t0;
        // Cancel remaining body to save quota.
        try {
          await ttsReader.cancel();
        } catch {
          /* ignore */
        }
        break;
      }
    }
    samples.push({
      ok: tTtsFirstMs != null,
      tLlmFirstMs,
      tTtsFirstMs,
      chars: spoken.length,
    });
  }

  const ok = samples.filter((s) => s.ok);
  return {
    skipped: false,
    note: "Direct Groq stream → Cartesia bytes (no STT, no WS, no tools). Lower bound for ideal sentence-stream path.",
    n: ok.length,
    serverLlmFirstMs: summarize(
      "groq first token",
      ok.map((s) => s.tLlmFirstMs),
    ),
    floorTtsFirstMs: summarize(
      "groq+cartesia first audio",
      ok.map((s) => s.tTtsFirstMs),
    ),
    samples,
  };
}

const indexed = await ensureRepo();
console.error(`repo=${indexed} base=${base} rounds=${rounds}`);
const session = await measureSession(indexed);
const ok = session.samples.filter((s) => s.timing?.tTtsFirstMs != null);

const floor = await measureStreamingFloor(5);

const report = {
  measuredAt: new Date().toISOString(),
  base,
  repoId: indexed,
  providers: session.providers,
  roundsAttempted: rounds,
  roundsOk: ok.length,
  targetP50Ms: 800,
  withRepoVoice: {
    note: "Real product path: linked repo (tools offered) → LLM → Cartesia while voice slot held. Same timer users see as timing.tTtsFirstMs.",
    tTtsFirstMs: summarize(
      "tTtsFirstMs",
      ok.map((s) => s.timing.tTtsFirstMs),
    ),
    tLlmFirstMs: summarize(
      "tLlmFirstMs",
      ok.map((s) => s.timing.tLlmFirstMs),
    ),
    clientFirstAudioMs: summarize(
      "client first audio",
      ok.map((s) => s.firstAudioMs),
    ),
    meetsTargetP50:
      ok.length >= 5 &&
      percentile(
        ok
          .map((s) => s.timing.tTtsFirstMs)
          .filter((n) => Number.isFinite(n))
          .sort((a, b) => a - b),
        50,
      ) <= 800,
  },
  streamingFloor: floor,
  honestCopy: null,
};

const p50 = report.withRepoVoice.tTtsFirstMs.p50;
const floorP50 = floor.skipped ? null : floor.floorTtsFirstMs.p50;
report.honestCopy = {
  headline:
    p50 == null
      ? "Not enough successful hosted samples to quote a number yet."
      : `Measured hosted reply audio p50 ≈ ${p50} ms (${ok.length} turns on ${base}, linked repo).`,
  detail: [
    `Target in the docs is ~800 ms p50 for no-tool hosted voice.`,
    p50 != null
      ? `This run's with-repo p50 is ${p50} ms (p90 ${report.withRepoVoice.tTtsFirstMs.p90} ms).`
      : null,
    floorP50 != null
      ? `Direct Groq→Cartesia streaming floor p50 ≈ ${floorP50} ms (no STT/WS/tools).`
      : floor.reason,
    `Do not promise 800 ms unless with-repo (or true voice) p50 is ≤800 under this harness.`,
  ].filter(Boolean),
};

console.log(JSON.stringify(report, null, 2));
process.exit(ok.length ? 0 : 1);

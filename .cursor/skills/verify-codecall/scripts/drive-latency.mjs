#!/usr/bin/env node
/**
 * Latency harness for the ~800 ms no-tool hosted voice SLA.
 *
 * Without Deepgram+Cartesia+Groq keys this still exercises /api/metrics/latency
 * and records text-turn timings. After a real voice session on the same server
 * process, re-run to see noToolHostedTtsFirstMs.p50 vs target 800.
 */
import {
  baseUrl,
  defaultPort,
  ensureDirs,
  runId,
  writeJson,
  wsUrl,
} from "./lib.mjs";

const id = runId();
const paths = await ensureDirs(id);
const port = defaultPort();
const base = baseUrl(port);
const repoId = process.env.CODECALL_VERIFY_REPO_ID ?? "sindresorhus/is";
const rounds = Number(process.env.CODECALL_VERIFY_LATENCY_ROUNDS ?? 3);

async function fetchLatency() {
  const res = await fetch(`${base}/api/metrics/latency`);
  if (!res.ok) throw new Error(`latency HTTP ${res.status}`);
  return res.json();
}

async function oneTextTurn(text) {
  const events = [];
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl(port));
    const timer = setTimeout(() => {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      reject(new Error("text turn timeout"));
    }, 45_000);

    ws.addEventListener("open", () => {
      ws.send(JSON.stringify({ type: "text_message", text, repoId }));
    });
    ws.addEventListener("message", (msg) => {
      let parsed;
      try {
        parsed = JSON.parse(String(msg.data));
      } catch {
        return;
      }
      events.push(parsed);
      if (parsed?.type === "timing") {
        clearTimeout(timer);
        ws.close();
        resolve({ timing: parsed.timing, events });
      }
    });
    ws.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("ws error"));
    });
  });
}

const before = await fetchLatency().catch((e) => ({ error: String(e) }));
const turnResults = [];
for (let i = 0; i < rounds; i++) {
  try {
    const r = await oneTextTurn(
      `Latency probe ${i + 1}: say hi in one short sentence.`,
    );
    turnResults.push({ ok: true, timing: r.timing });
  } catch (err) {
    turnResults.push({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
const after = await fetchLatency().catch((e) => ({ error: String(e) }));

const proof = {
  feature: "latency-harness",
  ok: !after.error,
  targetP50Ms: 800,
  note:
    "noToolHostedTtsFirstMs fills after hosted voice turns (Deepgram+Cartesia). Text probes only add path=text samples.",
  before,
  turnResults,
  after,
  meetsHostedTarget: after?.noToolHostedTtsFirstMs?.meetsTarget ?? null,
};

await writeJson(`${paths.artifacts}/latency.json`, proof);
console.log(JSON.stringify(proof, null, 2));
process.exit(proof.ok ? 0 : 1);

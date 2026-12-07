import type { Cite, ServerEvent } from "@codecall/shared";
import { budget } from "../budget.js";
import { recordTurnTiming } from "../metrics.js";
import { getLatestMeta } from "../repo/cache.js";
import type { LlmMessage, LlmProvider, TtsProvider } from "../providers/types.js";
import { CODE_TOOL_DEFINITIONS } from "./codeTools.js";
import { executeCodeTool } from "./runTool.js";
import { SentenceFlusher } from "./sentenceFlush.js";
import { sanitizeSpokenReply } from "./spokenText.js";
import { speakText } from "./speakText.js";
import { armToolFiller } from "./toolFiller.js";

function groundedCite(repoId: string | undefined, cite: Cite | undefined): Cite | undefined {
  if (!cite || !repoId) return undefined;
  const meta = getLatestMeta(repoId);
  if (!meta) return undefined;
  const path = cite.path.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!meta.files.some((f) => f.path === path)) return undefined;
  if (cite.endLine < cite.startLine) return undefined;
  return { ...cite, path };
}

const SYSTEM_PROMPT = `You are CodeCall, a voice-friendly coding assistant for one indexed GitHub repository.
Answer in at most 1-2 short spoken sentences.
Never use markdown, code fences, bullet lists, or dashes (including em dashes). Prefer plain words and commas.
Use tools to look up real files and lines. Never invent paths. If you cannot find something, say so clearly.
When you cite code, prefer tools first, then answer briefly.
When calling tools, always include every required argument (search needs query, read_file needs path, find_definition needs symbol).`;

function isToolSchemaError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("tool_use_failed") ||
    m.includes("tool call validation failed") ||
    m.includes("failed_generation") ||
    m.includes("tool choice is none")
  );
}

type TurnPath = "hosted" | "byok" | "local" | "fallback" | "text";

function pathForLlm(llm: LlmProvider, speaking: boolean): TurnPath {
  if (!speaking) return "text";
  if (
    llm.name === "openai_compatible" ||
    llm.name === "openai" ||
    llm.name === "sarvam"
  ) {
    return "byok";
  }
  if (llm.name === "groq") return "hosted";
  return "hosted";
}

export type TextTurnResult = {
  reply: string;
  timing: {
    turnId: string;
    tLlmFirstMs?: number;
    tTtsFirstMs?: number;
    tToolMs?: number;
    estimatedCostUsd: number;
    path: TurnPath;
  };
};

/** Keep tool loops short — gpt-oss often 400s on long no-tools finales. */
const MAX_TOOL_ROUNDS = 2;

export type SpeakOpts = {
  tts: TtsProvider;
  onAudio: (chunk: Buffer) => void;
};

async function deliverReply(opts: {
  reply: string;
  turnId: string;
  t0: number;
  tLlmFirstMs?: number;
  tToolMs?: number;
  estimatedCostUsd: number;
  path?: TurnPath;
  speak?: SpeakOpts;
  emit: (event: ServerEvent) => void;
  signal?: AbortSignal;
}): Promise<TextTurnResult> {
  const path = opts.path ?? (opts.speak ? "hosted" : "text");
  budget.recordLlmSpend(opts.estimatedCostUsd);
  const reply = sanitizeSpokenReply(opts.reply);

  opts.emit({
    type: "transcript",
    role: "assistant",
    text: reply,
    final: true,
  });

  let tTtsFirstMs: number | undefined;

  if (opts.speak && reply.trim()) {
    opts.emit({ type: "speak", text: reply, turnId: opts.turnId });
    opts.emit({ type: "state", state: "speaking" });
    try {
      const spoken = await speakText({
        text: reply,
        tts: opts.speak.tts,
        onAudio: opts.speak.onAudio,
        signal: opts.signal,
        startedAt: opts.t0,
      });
      tTtsFirstMs = spoken.tTtsFirstMs;
      if (spoken.charsSpoken > 0) {
        // Rough Cartesia-ish estimate until real metering lands
        budget.recordVoiceSpend(spoken.charsSpoken * 0.000015);
      }
    } catch (err) {
      if (!opts.signal?.aborted) {
        opts.emit({
          type: "error",
          code: "tts_error",
          message: err instanceof Error ? err.message : "TTS failed",
          recoverable: true,
        });
      }
    }
  }

  const timing = {
    turnId: opts.turnId,
    tLlmFirstMs: opts.tLlmFirstMs,
    tTtsFirstMs,
    tToolMs: opts.tToolMs,
    estimatedCostUsd: opts.estimatedCostUsd,
    path,
  };
  recordTurnTiming(timing);
  opts.emit({ type: "timing", timing });

  return {
    reply,
    timing,
  };
}

/** Stream final spoken answer (no tools) with sentence-flush TTS. */
async function streamSpokenAnswer(opts: {
  llm: LlmProvider;
  messages: LlmMessage[];
  turnId: string;
  t0: number;
  tLlmFirstMs?: number;
  tToolMs?: number;
  estimatedCostUsd: number;
  speak: SpeakOpts;
  emit: (event: ServerEvent) => void;
  signal?: AbortSignal;
}): Promise<TextTurnResult> {
  let reply = "";
  let tLlmFirstMs = opts.tLlmFirstMs;
  let tTtsFirstMs: number | undefined;
  let estimatedCostUsd = opts.estimatedCostUsd + 0.002;

  opts.emit({ type: "state", state: "speaking" });

  const flusher = new SentenceFlusher(async (unit) => {
    const clean = sanitizeSpokenReply(unit);
    if (!clean) return;
    await opts.speak.tts.synthesize(
      clean,
      {
        onAudio(chunk) {
          if (tTtsFirstMs == null) tTtsFirstMs = Date.now() - opts.t0;
          opts.speak.onAudio(chunk);
        },
        onDone() {},
        onError() {},
      },
      opts.signal,
    );
    budget.recordVoiceSpend(clean.length * 0.000015);
  });

  for await (const ev of opts.llm.chatStream(opts.messages, [], opts.signal)) {
    if (ev.type === "token") {
      if (tLlmFirstMs == null) tLlmFirstMs = Date.now() - opts.t0;
      reply += ev.text;
      await flusher.push(ev.text);
    }
  }
  await flusher.end();

  reply = sanitizeSpokenReply(reply.replace(/\s+/g, " ").trim());
  if (!reply) {
    reply = "I could not form an answer from the repo tools.";
  }

  opts.emit({
    type: "speak",
    text: reply,
    turnId: opts.turnId,
  });
  opts.emit({
    type: "transcript",
    role: "assistant",
    text: reply,
    final: true,
  });
  budget.recordLlmSpend(estimatedCostUsd);
  const timing = {
    turnId: opts.turnId,
    tLlmFirstMs,
    tTtsFirstMs,
    tToolMs: opts.tToolMs,
    estimatedCostUsd,
    path: pathForLlm(opts.llm, true),
  };
  recordTurnTiming(timing);
  opts.emit({ type: "timing", timing });

  return {
    reply,
    timing,
  };
}

export async function runTextTurn(opts: {
  llm: LlmProvider;
  history: LlmMessage[];
  userText: string;
  repoId?: string;
  speak?: SpeakOpts;
  emit: (event: ServerEvent) => void;
  signal?: AbortSignal;
}): Promise<TextTurnResult> {
  const turnId = crypto.randomUUID();
  const t0 = Date.now();

  if (!budget.canUseLlm()) {
    opts.emit({
      type: "error",
      code: "llm_budget",
      message:
        "Daily LLM budget spent. Continuing with a short canned reply (text only).",
      recoverable: true,
    });
    const reply =
      "The daily language model budget is used up. Try again tomorrow or raise LLM_DAILY_BUDGET_USD.";
    // Never spend remaining voice budget speaking the outage line.
    return deliverReply({
      reply,
      turnId,
      t0,
      estimatedCostUsd: 0,
      speak: undefined,
      emit: opts.emit,
      signal: opts.signal,
    });
  }

  const repoMeta = opts.repoId ? getLatestMeta(opts.repoId) : null;
  const repoLine = repoMeta
    ? `Active repo: ${repoMeta.repoId} @ ${repoMeta.sha.slice(0, 7)} (${repoMeta.fileCount} files).${repoMeta.summary ? ` Summary: ${repoMeta.summary}` : ""}`
    : "No repo is indexed for this turn. Ask the user to load a public GitHub URL first.";

  const messages: LlmMessage[] = [
    { role: "system", content: `${SYSTEM_PROMPT}\n${repoLine}` },
    ...opts.history,
    { role: "user", content: opts.userText },
  ];

  const tools = opts.repoId ? [...CODE_TOOL_DEFINITIONS] : [];
  let tLlmFirstMs: number | undefined;
  let tToolMs: number | undefined;
  let estimatedCostUsd = 0;

  try {
    // Voice + no tools: stream tokens and sentence-flush to TTS for lower TTFB
    if (opts.speak && tools.length === 0) {
      return await streamSpokenAnswer({
        llm: opts.llm,
        messages,
        turnId,
        t0,
        estimatedCostUsd,
        speak: opts.speak,
        emit: opts.emit,
        signal: opts.signal,
      });
    }

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      if (tLlmFirstMs == null) tLlmFirstMs = Date.now() - t0;
      let result;
      try {
        result = await opts.llm.chat(messages, tools, opts.signal);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        // Groq (esp. Qwen) sometimes emits invalid tool JSON / <tool_call> XML.
        // Fall back to a no-tools answer so voice/text turns still complete.
        if (tools.length > 0 && isToolSchemaError(message)) {
          opts.emit({
            type: "error",
            code: "tool_schema",
            message:
              "Model tool call was invalid; answering without tools this turn.",
            recoverable: true,
          });
          result = await opts.llm.chat(messages, [], opts.signal);
          estimatedCostUsd += 0.002;
          const reply = sanitizeSpokenReply(
            result.content.trim() ||
              "I could not look that up cleanly. Try asking again more specifically.",
          );
          return deliverReply({
            reply,
            turnId,
            t0,
            tLlmFirstMs,
            tToolMs,
            estimatedCostUsd,
            path: pathForLlm(opts.llm, Boolean(opts.speak)),
            speak: opts.speak,
            emit: opts.emit,
            signal: opts.signal,
          });
        }
        throw err;
      }
      estimatedCostUsd += 0.002;

      // Drop incomplete tool calls so we never execute empty search/query.
      result = {
        ...result,
        toolCalls: result.toolCalls.filter((call) => {
          if (call.name === "search") {
            return typeof call.arguments.query === "string" &&
              call.arguments.query.trim() !== "";
          }
          if (call.name === "find_definition") {
            return typeof call.arguments.symbol === "string" &&
              call.arguments.symbol.trim() !== "";
          }
          if (call.name === "read_file") {
            return typeof call.arguments.path === "string" &&
              call.arguments.path.trim() !== "";
          }
          return true;
        }),
      };

      if (!result.toolCalls.length) {
        const reply = sanitizeSpokenReply(
          result.content.trim() ||
            "I could not form an answer from the repo tools.",
        );

        return deliverReply({
          reply,
          turnId,
          t0,
          tLlmFirstMs,
          tToolMs,
          estimatedCostUsd,
          path: pathForLlm(opts.llm, Boolean(opts.speak)),
          speak: opts.speak,
          emit: opts.emit,
          signal: opts.signal,
        });
      }

      messages.push({
        role: "assistant",
        content: result.content,
        toolCalls: result.toolCalls,
      });

      opts.emit({ type: "state", state: "tool_pending" });
      const toolStarted = Date.now();
      const filler =
        opts.speak != null
          ? armToolFiller({
              tts: opts.speak.tts,
              onAudio: opts.speak.onAudio,
              emit: opts.emit,
              turnId,
              signal: opts.signal,
            })
          : null;

      try {
        for (const call of result.toolCalls) {
          opts.emit({
            type: "tool_start",
            name: call.name,
            args: call.arguments,
          });

          if (!opts.repoId) {
            const payload = { error: "No repoId for tools" };
            messages.push({
              role: "tool",
              toolCallId: call.id,
              name: call.name,
              content: JSON.stringify(payload),
            });
            opts.emit({
              type: "tool_end",
              name: call.name,
              ok: false,
              summary: "missing repo",
            });
            continue;
          }

          const exec = await executeCodeTool(opts.repoId, call);
          messages.push({
            role: "tool",
            toolCallId: call.id,
            name: call.name,
            content: JSON.stringify(exec.payload).slice(0, 12_000),
          });
          opts.emit({
            type: "tool_end",
            name: call.name,
            ok: exec.ok,
            summary: exec.summary,
          });
          const cite = groundedCite(opts.repoId, exec.cite);
          if (cite) {
            opts.emit({ type: "cite", cite });
          }
        }
      } finally {
        filler?.cancel();
      }

      tToolMs = (tToolMs ?? 0) + (Date.now() - toolStarted);
      opts.emit({ type: "state", state: "thinking" });
      // Finalize after the first successful tool round. Extra rounds make
      // Groq gpt-oss more likely to 400 on the no-tools closing call.
      break;
    }

    // Tool loop done — stream final spoken answer when voice, else chat
    if (opts.speak) {
      return await streamSpokenAnswer({
        llm: opts.llm,
        messages,
        turnId,
        t0,
        tLlmFirstMs,
        tToolMs,
        estimatedCostUsd,
        speak: opts.speak,
        emit: opts.emit,
        signal: opts.signal,
      });
    }

    const finale = await opts.llm.chat(messages, [], opts.signal);
    estimatedCostUsd += 0.002;
    const reply =
      finale.content.trim() ||
      "I looked through the repo tools but could not finish a short answer.";
    return deliverReply({
      reply,
      turnId,
      t0,
      tLlmFirstMs,
      tToolMs,
      estimatedCostUsd,
      path: pathForLlm(opts.llm, false),
      emit: opts.emit,
      signal: opts.signal,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "LLM request failed";
    const friendly =
      /invalid_api_key|Invalid API Key|401/i.test(message)
        ? "The LLM API key was rejected. Open Settings, paste a fresh Groq key, Save, then try again."
        : /model_not_found|decommissioned|does not exist/i.test(message)
          ? "That LLM model is unavailable. Switch Settings → Advanced to Auto (or openai/gpt-oss-20b) and Save."
          : /429|rate limit/i.test(message)
            ? "The LLM provider rate-limited us. Wait a few seconds and ask again."
            : "I hit a model error. Check Settings keys, or switch Advanced LLM to Auto.";
    opts.emit({
      type: "error",
      code: "llm_error",
      message: `${friendly} (${message.slice(0, 160)})`,
      recoverable: true,
    });
    opts.emit({ type: "transcript", role: "assistant", text: friendly, final: true });
    return {
      reply: friendly,
      timing: {
        turnId,
        tLlmFirstMs,
        tToolMs,
        estimatedCostUsd: 0,
        path: pathForLlm(opts.llm, Boolean(opts.speak)),
      },
    };
  }
}

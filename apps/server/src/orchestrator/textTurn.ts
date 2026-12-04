import type { ServerEvent } from "@codecall/shared";
import { budget } from "../budget.js";
import { getLatestMeta } from "../repo/cache.js";
import type { LlmMessage, LlmProvider } from "../providers/types.js";
import { CODE_TOOL_DEFINITIONS } from "./codeTools.js";
import { executeCodeTool } from "./runTool.js";

const SYSTEM_PROMPT = `You are CodeCall, a voice-friendly coding assistant for one indexed GitHub repository.
Answer in at most 1-2 short spoken sentences. No markdown, no code dumps, no bullet lists.
Use tools to look up real files and lines. Never invent paths. If you cannot find something, say so clearly.
When you cite code, prefer tools first, then answer briefly.`;

export type TextTurnResult = {
  reply: string;
  timing: {
    turnId: string;
    tLlmFirstMs?: number;
    tToolMs?: number;
    estimatedCostUsd: number;
    path: "text";
  };
};

const MAX_TOOL_ROUNDS = 3;

export async function runTextTurn(opts: {
  llm: LlmProvider;
  history: LlmMessage[];
  userText: string;
  repoId?: string;
  emit: (event: ServerEvent) => void;
  signal?: AbortSignal;
}): Promise<TextTurnResult> {
  const turnId = crypto.randomUUID();
  const t0 = Date.now();

  if (!budget.canUseLlm()) {
    const reply =
      "The daily language model budget is used up. Try again tomorrow or raise LLM_DAILY_BUDGET_USD.";
    opts.emit({ type: "transcript", role: "assistant", text: reply, final: true });
    return {
      reply,
      timing: { turnId, estimatedCostUsd: 0, path: "text" },
    };
  }

  const repoMeta = opts.repoId ? getLatestMeta(opts.repoId) : null;
  const repoLine = repoMeta
    ? `Active repo: ${repoMeta.repoId} @ ${repoMeta.sha.slice(0, 7)} (${repoMeta.fileCount} files).`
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
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      if (tLlmFirstMs == null) tLlmFirstMs = Date.now() - t0;
      const result = await opts.llm.chat(messages, tools, opts.signal);
      estimatedCostUsd += 0.002;

      if (!result.toolCalls.length) {
        const reply =
          result.content.trim() ||
          "I could not form an answer from the repo tools.";
        budget.recordLlmSpend(estimatedCostUsd);
        opts.emit({
          type: "transcript",
          role: "assistant",
          text: reply,
          final: true,
        });
        opts.emit({
          type: "timing",
          timing: {
            turnId,
            tLlmFirstMs,
            tToolMs,
            estimatedCostUsd,
            path: "text",
          },
        });
        return {
          reply,
          timing: { turnId, tLlmFirstMs, tToolMs, estimatedCostUsd, path: "text" },
        };
      }

      messages.push({
        role: "assistant",
        content: result.content,
        toolCalls: result.toolCalls,
      });

      opts.emit({ type: "state", state: "tool_pending" });
      const toolStarted = Date.now();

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
        if (exec.cite) {
          opts.emit({ type: "cite", cite: exec.cite });
        }
      }

      tToolMs = (tToolMs ?? 0) + (Date.now() - toolStarted);
      opts.emit({ type: "state", state: "thinking" });
    }

    // Tool loop exhausted — one final no-tool answer
    const finale = await opts.llm.chat(messages, [], opts.signal);
    estimatedCostUsd += 0.002;
    budget.recordLlmSpend(estimatedCostUsd);
    const reply =
      finale.content.trim() ||
      "I looked through the repo tools but could not finish a short answer.";
    opts.emit({ type: "transcript", role: "assistant", text: reply, final: true });
    opts.emit({
      type: "timing",
      timing: {
        turnId,
        tLlmFirstMs,
        tToolMs,
        estimatedCostUsd,
        path: "text",
      },
    });
    return {
      reply,
      timing: { turnId, tLlmFirstMs, tToolMs, estimatedCostUsd, path: "text" },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "LLM request failed";
    opts.emit({
      type: "error",
      code: "llm_error",
      message,
      recoverable: true,
    });
    const reply = "I hit a model error. Check the server logs and API key.";
    opts.emit({ type: "transcript", role: "assistant", text: reply, final: true });
    return {
      reply,
      timing: { turnId, tLlmFirstMs, tToolMs, estimatedCostUsd: 0, path: "text" },
    };
  }
}

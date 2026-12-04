import type { ServerEvent } from "@codecall/shared";
import { budget } from "../budget.js";
import type { LlmMessage, LlmProvider } from "../providers/types.js";

const SYSTEM_PROMPT = `You are CodeCall, a voice-friendly coding assistant for a GitHub repository.
Answer in at most 1-2 short spoken sentences. No markdown, no code dumps, no bullet lists.
If you lack repo context yet, say what you would look up next in plain speech.`;

export type TextTurnResult = {
  reply: string;
  timing: {
    turnId: string;
    tLlmFirstMs?: number;
    estimatedCostUsd: number;
    path: "text";
  };
};

export async function runTextTurn(opts: {
  llm: LlmProvider;
  history: LlmMessage[];
  userText: string;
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

  const messages: LlmMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...opts.history,
    { role: "user", content: opts.userText },
  ];

  let reply = "";
  let tLlmFirstMs: number | undefined;

  try {
    for await (const ev of opts.llm.chatStream(messages, [], opts.signal)) {
      if (ev.type === "token") {
        if (tLlmFirstMs == null) tLlmFirstMs = Date.now() - t0;
        reply += ev.text;
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "LLM request failed";
    opts.emit({
      type: "error",
      code: "llm_error",
      message,
      recoverable: true,
    });
    reply = "I hit a model error. Check the server logs and API key.";
  }

  reply = reply.trim() || "I could not form an answer.";
  // Rough stub cost — refine with real token usage later
  const estimatedCostUsd = 0.002;
  budget.recordLlmSpend(estimatedCostUsd);

  opts.emit({ type: "transcript", role: "assistant", text: reply, final: true });
  opts.emit({
    type: "timing",
    timing: {
      turnId,
      tLlmFirstMs,
      estimatedCostUsd,
      path: "text",
    },
  });

  return {
    reply,
    timing: { turnId, tLlmFirstMs, estimatedCostUsd, path: "text" },
  };
}

import { env } from "../config.js";
import type { LlmMessage, LlmProvider, LlmStreamEvent } from "./types.js";

type GroqChatChunk = {
  choices?: Array<{
    delta?: { content?: string | null };
    finish_reason?: string | null;
  }>;
};

export class GroqLlmProvider implements LlmProvider {
  readonly name = "groq";

  constructor(
    private readonly apiKey: string,
    private readonly model: string = env.llmModel,
  ) {}

  async *chatStream(
    messages: LlmMessage[],
    _tools: unknown[],
    signal?: AbortSignal,
  ): AsyncIterable<LlmStreamEvent> {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        stream: true,
        temperature: 0.4,
        max_tokens: 180,
        messages: messages.map((m) => ({
          role: m.role === "tool" ? "assistant" : m.role,
          content: m.content,
        })),
      }),
      signal,
    });

    if (!res.ok || !res.body) {
      const body = await res.text().catch(() => "");
      throw new Error(`Groq error ${res.status}: ${body.slice(0, 240)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (data === "[DONE]") {
          yield { type: "done" };
          return;
        }
        try {
          const json = JSON.parse(data) as GroqChatChunk;
          const token = json.choices?.[0]?.delta?.content;
          if (token) yield { type: "token", text: token };
        } catch {
          /* skip partial JSON lines */
        }
      }
    }

    yield { type: "done" };
  }
}

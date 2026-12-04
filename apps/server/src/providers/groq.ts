import { env } from "../config.js";
import type {
  LlmChatResult,
  LlmMessage,
  LlmProvider,
  LlmStreamEvent,
  LlmToolCall,
} from "./types.js";

type GroqChatChunk = {
  choices?: Array<{
    delta?: {
      content?: string | null;
      tool_calls?: Array<{
        index?: number;
        id?: string;
        function?: { name?: string; arguments?: string };
      }>;
    };
    finish_reason?: string | null;
  }>;
};

type GroqMessage = {
  role: string;
  content?: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
};

function toGroqMessages(messages: LlmMessage[]): GroqMessage[] {
  return messages.map((m) => {
    if (m.role === "tool") {
      return {
        role: "tool",
        content: m.content,
        tool_call_id: m.toolCallId,
      };
    }
    if (m.role === "assistant" && m.toolCalls?.length) {
      return {
        role: "assistant",
        content: m.content || null,
        tool_calls: m.toolCalls.map((c) => ({
          id: c.id,
          type: "function" as const,
          function: {
            name: c.name,
            arguments: JSON.stringify(c.arguments ?? {}),
          },
        })),
      };
    }
    return {
      role: m.role,
      content: m.content,
      name: m.name,
    };
  });
}

function parseArgs(raw: string | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === "object" && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export class GroqLlmProvider implements LlmProvider {
  readonly name = "groq";

  constructor(
    private readonly apiKey: string,
    private readonly model: string = env.llmModel,
  ) {}

  async chat(
    messages: LlmMessage[],
    tools: unknown[],
    signal?: AbortSignal,
  ): Promise<LlmChatResult> {
    const body: Record<string, unknown> = {
      model: this.model,
      stream: false,
      temperature: 0.3,
      max_tokens: 500,
      messages: toGroqMessages(messages),
    };
    if (tools.length > 0) {
      body.tools = tools;
      body.tool_choice = "auto";
    }

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Groq error ${res.status}: ${errBody.slice(0, 240)}`);
    }

    const json = (await res.json()) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{
            id: string;
            function?: { name?: string; arguments?: string };
          }>;
        };
      }>;
    };

    const msg = json.choices?.[0]?.message;
    const toolCalls: LlmToolCall[] = (msg?.tool_calls ?? []).map((c) => ({
      id: c.id,
      name: c.function?.name ?? "unknown",
      arguments: parseArgs(c.function?.arguments),
    }));

    return {
      content: (msg?.content ?? "").trim(),
      toolCalls,
    };
  }

  async *chatStream(
    messages: LlmMessage[],
    tools: unknown[],
    signal?: AbortSignal,
  ): AsyncIterable<LlmStreamEvent> {
    // For streaming final answers we omit tools to keep token stream simple
    void tools;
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
        messages: toGroqMessages(messages),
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
          /* skip */
        }
      }
    }

    yield { type: "done" };
  }
}

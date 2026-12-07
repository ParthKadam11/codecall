import type {
  LlmChatResult,
  LlmMessage,
  LlmProvider,
  LlmStreamEvent,
  LlmToolCall,
} from "./types.js";

type ChatChunk = {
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

type ApiMessage = {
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

export type OpenAiCompatibleOpts = {
  /** Reported in /health and logs */
  name?: string;
  /** e.g. https://api.groq.com/openai/v1 or http://127.0.0.1:11434/v1 */
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Extra headers (e.g. Sarvam `api-subscription-key`). */
  extraHeaders?: Record<string, string>;
  /** When false, skip Authorization Bearer (vendor uses a custom key header only). */
  bearerAuth?: boolean;
};

function normalizeBaseUrl(url: string): string {
  return url.replace(/\/+$/, "");
}

function toApiMessages(messages: LlmMessage[]): ApiMessage[] {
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

const FINAL_SYSTEM =
  "You are CodeCall. Reply in 1-2 short spoken sentences. Never call tools. Never use markdown.";

/**
 * Collapse tool-call history into plain text so a no-tools final answer
 * does not trip Groq gpt-oss ("Tool choice is none, but model called a tool").
 * Replaces the tool-using system prompt — keeping it makes gpt-oss tool-call anyway.
 */
function flattenForFinalAnswer(messages: LlmMessage[]): LlmMessage[] {
  const toolBits: string[] = [];
  let firstUser = "";
  for (const m of messages) {
    if (m.role === "user" && !firstUser && !m.content.startsWith("Tool results:")) {
      firstUser = m.content;
    }
    if (m.role === "tool") {
      toolBits.push(`${m.name ?? "tool"}: ${m.content.slice(0, 1800)}`);
    }
  }
  const userParts = [
    firstUser ? `Question: ${firstUser}` : "",
    toolBits.length ? `Tool results:\n${toolBits.join("\n")}` : "",
    "Answer now in 1-2 short sentences. Do not call tools.",
  ].filter(Boolean);
  return [
    { role: "system", content: FINAL_SYSTEM },
    { role: "user", content: userParts.join("\n\n") },
  ];
}

/**
 * OpenAI Chat Completions–compatible LLM (Groq, OpenRouter, Ollama, LM Studio, Together, …).
 */
export class OpenAiCompatibleLlmProvider implements LlmProvider {
  readonly name: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly extraHeaders: Record<string, string>;
  private readonly bearerAuth: boolean;

  constructor(opts: OpenAiCompatibleOpts) {
    this.name = opts.name ?? "openai_compatible";
    this.baseUrl = normalizeBaseUrl(opts.baseUrl);
    this.apiKey = opts.apiKey;
    this.model = opts.model;
    this.extraHeaders = opts.extraHeaders ?? {};
    this.bearerAuth = opts.bearerAuth !== false;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      "content-type": "application/json",
      ...this.extraHeaders,
    };
    if (this.bearerAuth && this.apiKey) {
      h.authorization = `Bearer ${this.apiKey}`;
    }
    return h;
  }

  async chat(
    messages: LlmMessage[],
    tools: unknown[],
    signal?: AbortSignal,
  ): Promise<LlmChatResult> {
    if (this.bearerAuth && !this.apiKey.trim()) {
      throw new Error(
        `${this.name} error: missing API key. Paste a key in Settings and Save.`,
      );
    }
    const useTools = tools.length > 0;
    const apiMessages = toApiMessages(
      useTools ? messages : flattenForFinalAnswer(messages),
    );
    const body: Record<string, unknown> = {
      model: this.model,
      stream: false,
      temperature: 0.3,
      max_tokens: 500,
      messages: apiMessages,
    };
    if (useTools) {
      body.tools = tools;
      body.tool_choice = "auto";
      // Prefer one well-formed call; reduces Groq tool_use_failed from partial args.
      body.parallel_tool_calls = false;
    }

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
      signal,
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      // Last resort: if gpt-oss still tries to tool-call with no tools wired,
      // return a short grounded blurb from the tool payloads instead of failing the turn.
      if (
        !useTools &&
        /Tool choice is none.*called a tool|tool_use_failed/i.test(errBody)
      ) {
        const bits = messages
          .filter((m) => m.role === "tool")
          .map((m) => m.content.slice(0, 280));
        const fallback =
          bits.length > 0
            ? `From the repo lookup: ${bits[0]!.replace(/\s+/g, " ").slice(0, 220)}`
            : "I found repo context but the model refused to answer without tools. Try asking again.";
        return { content: fallback, toolCalls: [] };
      }
      throw new Error(
        `${this.name} error ${res.status}: ${errBody.slice(0, 240)}`,
      );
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

    const msg = json.choices?.[0]?.message as
      | {
          content?: string | null;
          reasoning?: string | null;
          tool_calls?: Array<{
            id: string;
            function?: { name?: string; arguments?: string };
          }>;
        }
      | undefined;
    const toolCalls: LlmToolCall[] = (msg?.tool_calls ?? []).map((c) => ({
      id: c.id,
      name: c.function?.name ?? "unknown",
      arguments: parseArgs(c.function?.arguments),
    }));

    let content = (msg?.content ?? "").trim();
    // gpt-oss often returns empty `content` after tools. Prefer a short
    // grounded blurb from tool payloads over leaking chain-of-thought.
    if (!content && !toolCalls.length) {
      const bits = messages
        .filter((m) => m.role === "tool")
        .map((m) => m.content.replace(/\s+/g, " ").slice(0, 180));
      if (bits.length) {
        content = `From the repo lookup: ${bits[0]}`;
      }
    }
    return {
      content,
      toolCalls,
    };
  }

  async *chatStream(
    messages: LlmMessage[],
    tools: unknown[],
    signal?: AbortSignal,
  ): AsyncIterable<LlmStreamEvent> {
    // Streaming final answers omit tools to keep the token stream simple.
    void tools;
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        model: this.model,
        stream: true,
        temperature: 0.4,
        max_tokens: 180,
        // Same flatten as chat() — gpt-oss otherwise 400s mid-stream.
        messages: toApiMessages(flattenForFinalAnswer(messages)),
      }),
      signal,
    });

    if (!res.ok || !res.body) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `${this.name} error ${res.status}: ${body.slice(0, 240)}`,
      );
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
          const json = JSON.parse(data) as ChatChunk;
          const token = json.choices?.[0]?.delta?.content;
          if (token) yield { type: "token", text: token };
        } catch {
          /* skip malformed SSE lines */
        }
      }
    }

    yield { type: "done" };
  }
}

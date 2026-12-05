import type {
  LlmChatResult,
  LlmMessage,
  LlmProvider,
  LlmStreamEvent,
  LlmToolCall,
} from "./types.js";

type OpenAiTool = {
  type?: string;
  function?: {
    name?: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
};

type AnthropicContent =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | {
      type: "tool_result";
      tool_use_id: string;
      content: string;
    };

type AnthropicMessage = {
  role: "user" | "assistant";
  content: string | AnthropicContent[];
};

function toAnthropicTools(tools: unknown[]) {
  return (tools as OpenAiTool[])
    .map((t) => t.function)
    .filter((f): f is NonNullable<OpenAiTool["function"]> => Boolean(f?.name))
    .map((f) => ({
      name: f.name!,
      description: f.description ?? "",
      input_schema: f.parameters ?? { type: "object", properties: {} },
    }));
}

function toAnthropicPayload(messages: LlmMessage[]): {
  system: string;
  messages: AnthropicMessage[];
} {
  let system = "";
  const out: AnthropicMessage[] = [];

  for (const m of messages) {
    if (m.role === "system") {
      system = system ? `${system}\n${m.content}` : m.content;
      continue;
    }
    if (m.role === "tool") {
      const block: AnthropicContent = {
        type: "tool_result",
        tool_use_id: m.toolCallId ?? "",
        content: m.content,
      };
      const last = out[out.length - 1];
      if (last?.role === "user" && Array.isArray(last.content)) {
        last.content.push(block);
      } else {
        out.push({ role: "user", content: [block] });
      }
      continue;
    }
    if (m.role === "assistant" && m.toolCalls?.length) {
      const content: AnthropicContent[] = [];
      if (m.content.trim()) {
        content.push({ type: "text", text: m.content });
      }
      for (const c of m.toolCalls) {
        content.push({
          type: "tool_use",
          id: c.id,
          name: c.name,
          input: c.arguments ?? {},
        });
      }
      out.push({ role: "assistant", content });
      continue;
    }
    out.push({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    });
  }

  return { system, messages: out };
}

/**
 * Anthropic Messages API LLM (Claude).
 * Not OpenAI-compatible — own request/response + SSE shapes.
 */
export class AnthropicLlmProvider implements LlmProvider {
  readonly name = "anthropic";

  constructor(
    private readonly apiKey: string,
    private readonly model = "claude-sonnet-4-5",
  ) {}

  private headers(): Record<string, string> {
    return {
      "content-type": "application/json",
      "x-api-key": this.apiKey,
      "anthropic-version": "2023-06-01",
    };
  }

  async chat(
    messages: LlmMessage[],
    tools: unknown[],
    signal?: AbortSignal,
  ): Promise<LlmChatResult> {
    const { system, messages: msgs } = toAnthropicPayload(messages);
    const body: Record<string, unknown> = {
      model: this.model,
      max_tokens: 500,
      temperature: 0.3,
      messages: msgs,
    };
    if (system) body.system = system;
    const anthTools = toAnthropicTools(tools);
    if (anthTools.length) body.tools = anthTools;

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`anthropic error ${res.status}: ${errBody.slice(0, 240)}`);
    }

    const json = (await res.json()) as {
      content?: Array<{
        type?: string;
        text?: string;
        id?: string;
        name?: string;
        input?: Record<string, unknown>;
      }>;
    };

    let content = "";
    const toolCalls: LlmToolCall[] = [];
    for (const block of json.content ?? []) {
      if (block.type === "text" && block.text) content += block.text;
      if (block.type === "tool_use" && block.id && block.name) {
        toolCalls.push({
          id: block.id,
          name: block.name,
          arguments: block.input ?? {},
        });
      }
    }
    return { content: content.trim(), toolCalls };
  }

  async *chatStream(
    messages: LlmMessage[],
    tools: unknown[],
    signal?: AbortSignal,
  ): AsyncIterable<LlmStreamEvent> {
    void tools;
    const { system, messages: msgs } = toAnthropicPayload(messages);
    const body: Record<string, unknown> = {
      model: this.model,
      max_tokens: 180,
      temperature: 0.4,
      stream: true,
      messages: msgs,
    };
    if (system) body.system = system;

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok || !res.body) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`anthropic error ${res.status}: ${errBody.slice(0, 240)}`);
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
        if (!data || data === "[DONE]") continue;
        try {
          const json = JSON.parse(data) as {
            type?: string;
            delta?: { type?: string; text?: string };
          };
          if (
            json.type === "content_block_delta" &&
            json.delta?.type === "text_delta" &&
            json.delta.text
          ) {
            yield { type: "token", text: json.delta.text };
          }
          if (json.type === "message_stop") {
            yield { type: "done" };
            return;
          }
        } catch {
          /* skip malformed SSE */
        }
      }
    }
    yield { type: "done" };
  }
}

import type {
  LlmChatResult,
  LlmMessage,
  LlmProvider,
  LlmStreamEvent,
  SttHandlers,
  SttLiveSession,
  SttProvider,
  TtsHandlers,
  TtsProvider,
} from "./types.js";

export class StubSttProvider implements SttProvider {
  readonly name = "stub-stt";

  async connect(handlers: SttHandlers): Promise<SttLiveSession> {
    handlers.onOpen?.();
    return {
      sendPcm16() {},
      close() {},
    };
  }
}

export class StubTtsProvider implements TtsProvider {
  readonly name = "stub-tts";

  async synthesize(
    text: string,
    handlers: TtsHandlers,
    _signal?: AbortSignal,
  ): Promise<void> {
    void text;
    handlers.onDone();
  }
}

export class StubLlmProvider implements LlmProvider {
  readonly name = "stub-llm";

  async chat(
    messages: LlmMessage[],
    _tools: unknown[],
    _signal?: AbortSignal,
  ): Promise<LlmChatResult> {
    const last = messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
    return {
      content: `Stub LLM reply for: ${last.slice(0, 120)}. Set GROQ_API_KEY for real answers and tools.`,
      toolCalls: [],
    };
  }

  async *chatStream(
    messages: LlmMessage[],
    tools: unknown[],
    signal?: AbortSignal,
  ): AsyncIterable<LlmStreamEvent> {
    const { content } = await this.chat(messages, tools, signal);
    for (const word of content.split(" ")) {
      yield { type: "token", text: `${word} ` };
    }
    yield { type: "done" };
  }
}

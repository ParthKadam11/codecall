import type {
  LlmMessage,
  LlmProvider,
  LlmStreamEvent,
  SttHandlers,
  SttLiveSession,
  SttProvider,
  TtsHandlers,
  TtsProvider,
} from "./types.js";

//Dev stubs so the server boots without vendor keys. Replace via provider router when env keys are present.
 
export class StubSttProvider implements SttProvider {
  readonly name = "stub-stt";

  async connect(handlers: SttHandlers): Promise<SttLiveSession> {
    handlers.onOpen?.();
    return {
      sendPcm16() {
        /* no-op until Deepgram is wired */
      },
      close() {
        /* no-op */
      },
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
    // No audio bytes — client can still show `speak` events from orchestrator.
    void text;
    handlers.onDone();
  }
}

export class StubLlmProvider implements LlmProvider {
  readonly name = "stub-llm";

  async *chatStream(
    messages: LlmMessage[],
    _tools: unknown[],
    _signal?: AbortSignal,
  ): AsyncIterable<LlmStreamEvent> {
    const last = messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
    const reply = `I heard you ask about the repo. Stub LLM reply for: ${last.slice(0, 120)}. Wire GROQ_API_KEY or OPENAI_API_KEY for real answers.`;
    for (const word of reply.split(" ")) {
      yield { type: "token", text: `${word} ` };
    }
    yield { type: "done" };
  }
}

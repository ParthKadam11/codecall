export interface SttHandlers {
  onPartial(text: string): void;
  onFinal(text: string): void;
  onError(err: Error): void;
  onOpen?(): void;
}

export interface SttLiveSession {
  sendPcm16(chunk: Buffer): void;
  close(): void;
}

export interface SttProvider {
  readonly name: string;
  connect(handlers: SttHandlers): Promise<SttLiveSession>;
}

export interface TtsHandlers {
  onAudio(chunk: Buffer): void;
  onDone(): void;
  onError(err: Error): void;
}

export interface TtsProvider {
  readonly name: string;
  //Stream spoken audio for text. Implementations should support incremental sentence flushes from the orchestrator.
  
  synthesize(text: string, handlers: TtsHandlers, signal?: AbortSignal): Promise<void>;
}

export type LlmMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  name?: string;
  toolCallId?: string;
};

export type LlmToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export type LlmStreamEvent =
  | { type: "token"; text: string }
  | { type: "tool_call"; call: LlmToolCall }
  | { type: "done" };

export interface LlmProvider {
  readonly name: string;
  chatStream(
    messages: LlmMessage[],
    tools: unknown[],
    signal?: AbortSignal,
  ): AsyncIterable<LlmStreamEvent>;
}

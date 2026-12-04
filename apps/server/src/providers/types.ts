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
  synthesize(
    text: string,
    handlers: TtsHandlers,
    signal?: AbortSignal,
  ): Promise<void>;
}

export type LlmToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export type LlmMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  name?: string;
  toolCallId?: string;
  toolCalls?: LlmToolCall[];
};

export type LlmStreamEvent =
  | { type: "token"; text: string }
  | { type: "tool_call"; call: LlmToolCall }
  | { type: "done" };

export type LlmChatResult = {
  content: string;
  toolCalls: LlmToolCall[];
};

export interface LlmProvider {
  readonly name: string;
  chatStream(
    messages: LlmMessage[],
    tools: unknown[],
    signal?: AbortSignal,
  ): AsyncIterable<LlmStreamEvent>;
  /** Non-streaming turn — used for tool-calling loops */
  chat(
    messages: LlmMessage[],
    tools: unknown[],
    signal?: AbortSignal,
  ): Promise<LlmChatResult>;
}

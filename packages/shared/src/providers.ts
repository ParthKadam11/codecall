/**
 * Provider contracts — implementations live on the server.
 * Kept in shared so the web app can document capability flags without importing server code.
 */

export type VoicePath = "hosted" | "byok" | "local" | "fallback";

export interface SttPartial {
  text: string;
  isFinal: boolean;
}

export interface SttStream {
  writeAudio(chunk: Uint8Array): void;
  end(): void;
  cancel(): void;
}

export interface TtsStreamOptions {
  text: string;
  voiceId?: string;
}

export interface ProviderCapabilities {
  stt: VoicePath[];
  tts: VoicePath[];
  llm: string[];
}

/**
 * Provider contracts — implementations live on the server.
 * Kept in shared so the web app can document capability flags without importing server code.
 */

export type VoicePath = "hosted" | "byok" | "local" | "fallback" | "stub";

export type ProviderKind = "stt" | "tts" | "llm";

/** Stable ids used in env, /health, and set_providers. */
export type SttProviderId =
  | "deepgram"
  | "openai"
  | "sarvam"
  | "assemblyai"
  | "whisper-http"
  | "browser-lite"
  | "stub-stt";
export type TtsProviderId =
  | "cartesia"
  | "openai"
  | "sarvam"
  | "elevenlabs"
  | "piper-http"
  | "browser-lite"
  | "stub-tts";
export type LlmProviderId =
  | "groq"
  | "openai_compatible"
  | "openai"
  | "openrouter"
  | "ollama"
  | "anthropic"
  | "gemini"
  | "sarvam"
  | "stub-llm";

export type ProviderOption = {
  id: string;
  kind: ProviderKind;
  label: string;
  available: boolean;
  pathHint?: VoicePath;
};

export type ProviderSelection = {
  stt: string;
  tts: string;
  llm: string;
  path: VoicePath;
  llmModel?: string;
};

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

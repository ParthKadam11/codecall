import { env, voiceProvidersConfigured } from "../config.js";
import { CartesiaTtsProvider } from "./cartesia.js";
import { DeepgramSttProvider } from "./deepgram.js";
import { GroqLlmProvider } from "./groq.js";
import { OpenAiCompatibleLlmProvider } from "./openaiCompatible.js";
import { PiperTtsProvider } from "./piper.js";
import { StubLlmProvider, StubSttProvider, StubTtsProvider } from "./stub.js";
import type { LlmProvider, SttProvider, TtsProvider } from "./types.js";
import { WhisperSttProvider } from "./whisper.js";

export type ProviderBundle = {
  stt: SttProvider;
  tts: TtsProvider;
  llm: LlmProvider;
  path: "hosted" | "byok" | "local" | "fallback" | "stub";
};

function isLocalBaseUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return (
      u.hostname === "localhost" ||
      u.hostname === "127.0.0.1" ||
      u.hostname === "::1" ||
      u.hostname.endsWith(".local")
    );
  } catch {
    return false;
  }
}

function resolveOpenAiCompatible(name: string, defaultBase: string): LlmProvider {
  const baseUrl = env.llmBaseUrl || defaultBase;
  const apiKey =
    env.llmApiKey || env.openaiApiKey || env.groqApiKey || "local";
  const model =
    env.llmModel ||
    (name === "openai" ? "gpt-4o-mini" : "llama3.2");
  return new OpenAiCompatibleLlmProvider({
    name,
    baseUrl,
    apiKey,
    model,
  });
}

export function resolveLlm(): LlmProvider {
  const provider = env.llmProvider;

  if (provider === "openai_compatible") {
    if (!env.llmBaseUrl) return new StubLlmProvider();
    return resolveOpenAiCompatible("openai_compatible", env.llmBaseUrl);
  }

  if (provider === "openai") {
    if (!env.llmApiKey && !env.openaiApiKey && !env.llmBaseUrl) {
      return new StubLlmProvider();
    }
    return resolveOpenAiCompatible(
      "openai",
      "https://api.openai.com/v1",
    );
  }

  if (provider === "groq") {
    if (env.groqApiKey) {
      return new GroqLlmProvider(env.groqApiKey, env.llmModel);
    }
    // Allow pointing "groq" at a compatible mirror via LLM_BASE_URL + key.
    if (env.llmBaseUrl) {
      return resolveOpenAiCompatible("openai_compatible", env.llmBaseUrl);
    }
    return new StubLlmProvider();
  }

  // Unknown LLM_PROVIDER but LLM_BASE_URL set → treat as compatible.
  if (env.llmBaseUrl) {
    return resolveOpenAiCompatible(
      provider || "openai_compatible",
      env.llmBaseUrl,
    );
  }

  return new StubLlmProvider();
}

export function resolveStt(): SttProvider {
  if (env.deepgramApiKey) {
    return new DeepgramSttProvider(env.deepgramApiKey);
  }
  if (env.whisperUrl) {
    return new WhisperSttProvider(env.whisperUrl);
  }
  return new StubSttProvider();
}

export function resolveTts(): TtsProvider {
  if (env.cartesiaApiKey) {
    return new CartesiaTtsProvider(
      env.cartesiaApiKey,
      env.cartesiaVoiceId || undefined,
      env.cartesiaModel,
    );
  }
  if (env.piperUrl) {
    return new PiperTtsProvider(env.piperUrl);
  }
  return new StubTtsProvider();
}

export function resolveProviders(): ProviderBundle {
  const caps = voiceProvidersConfigured();
  const llm = resolveLlm();
  const stt = resolveStt();
  const tts = resolveTts();

  const llmLocal =
    (env.llmProvider === "openai_compatible" || Boolean(env.llmBaseUrl)) &&
    isLocalBaseUrl(env.llmBaseUrl);
  const llmByok =
    env.llmProvider === "openai_compatible" ||
    env.llmProvider === "openai" ||
    (Boolean(env.llmBaseUrl) && !llmLocal);

  if (caps.hosted && stt.name === "deepgram" && tts.name === "cartesia") {
    if (llmLocal) return { stt, tts, llm, path: "local" };
    if (llmByok && llm.name !== "groq") return { stt, tts, llm, path: "byok" };
    return { stt, tts, llm, path: "hosted" };
  }

  if (
    caps.fallback &&
    (stt.name === "whisper-http" || tts.name === "piper-http")
  ) {
    return { stt, tts, llm, path: llmLocal ? "local" : "fallback" };
  }

  if (stt.name === "deepgram" || tts.name === "cartesia") {
    if (llmLocal) return { stt, tts, llm, path: "local" };
    if (llmByok && llm.name !== "groq") return { stt, tts, llm, path: "byok" };
    return { stt, tts, llm, path: "hosted" };
  }

  if (stt.name === "whisper-http" || tts.name === "piper-http") {
    return { stt, tts, llm, path: llmLocal ? "local" : "fallback" };
  }

  if (llmLocal) return { stt, tts, llm, path: "local" };
  if (llm.name !== "stub" && llmByok) return { stt, tts, llm, path: "byok" };

  return { stt, tts, llm, path: "stub" };
}

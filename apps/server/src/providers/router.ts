import { env, voiceProvidersConfigured } from "../config.js";
import { CartesiaTtsProvider } from "./cartesia.js";
import { DeepgramSttProvider } from "./deepgram.js";
import { GroqLlmProvider } from "./groq.js";
import { StubLlmProvider, StubSttProvider, StubTtsProvider } from "./stub.js";
import type { LlmProvider, SttProvider, TtsProvider } from "./types.js";

export type ProviderBundle = {
  stt: SttProvider;
  tts: TtsProvider;
  llm: LlmProvider;
  path: "hosted" | "fallback" | "stub";
};

export function resolveLlm(): LlmProvider {
  if (env.llmProvider === "groq" && env.groqApiKey) {
    return new GroqLlmProvider(env.groqApiKey, env.llmModel);
  }
  if (env.openaiApiKey && env.llmProvider === "openai") {
    return new StubLlmProvider();
  }
  return new StubLlmProvider();
}

export function resolveStt(): SttProvider {
  if (env.deepgramApiKey) {
    return new DeepgramSttProvider(env.deepgramApiKey);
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
  return new StubTtsProvider();
}

export function resolveProviders(): ProviderBundle {
  const caps = voiceProvidersConfigured();
  const llm = resolveLlm();
  const stt = resolveStt();
  const tts = resolveTts();

  if (caps.hosted) {
    return { stt, tts, llm, path: "hosted" };
  }

  if (stt.name === "deepgram" || tts.name === "cartesia") {
    return { stt, tts, llm, path: "hosted" };
  }

  if (caps.fallback) {
    return { stt, tts, llm, path: "fallback" };
  }

  return { stt, tts, llm, path: "stub" };
}

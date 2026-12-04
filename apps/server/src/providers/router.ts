import { env, voiceProvidersConfigured } from "../config.js";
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
  // OpenAI-compatible path can share the same streaming shape later
  if (env.openaiApiKey && env.llmProvider === "openai") {
    // Not wired yet — fall through to stub with a clear name via stub
    return new StubLlmProvider();
  }
  return new StubLlmProvider();
}

export function resolveProviders(): ProviderBundle {
  const caps = voiceProvidersConfigured();
  const llm = resolveLlm();

  if (caps.hosted) {
    return {
      stt: new StubSttProvider(),
      tts: new StubTtsProvider(),
      llm,
      path: "hosted",
    };
  }

  if (caps.fallback) {
    return {
      stt: new StubSttProvider(),
      tts: new StubTtsProvider(),
      llm,
      path: "fallback",
    };
  }

  return {
    stt: new StubSttProvider(),
    tts: new StubTtsProvider(),
    llm,
    path: llm.name === "stub-llm" ? "stub" : "stub",
  };
}

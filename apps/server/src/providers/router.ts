import { env, voiceProvidersConfigured } from "../config.js";
import { StubLlmProvider, StubSttProvider, StubTtsProvider } from "./stub.js";
import type { LlmProvider, SttProvider, TtsProvider } from "./types.js";

export type ProviderBundle = {
  stt: SttProvider;
  tts: TtsProvider;
  llm: LlmProvider;
  path: "hosted" | "fallback" | "stub";
};

//Picks providers from env. Hosted Deepgram/Cartesia land in a follow-up;stubs keep local boot + typecheck green without keys.
 
export function resolveProviders(): ProviderBundle {
  const caps = voiceProvidersConfigured();
  const llm = new StubLlmProvider();

  if (caps.hosted) {
    // TODO: return DeepgramStt + CartesiaTts when implemented
    return {
      stt: new StubSttProvider(),
      tts: new StubTtsProvider(),
      llm,
      path: "hosted",
    };
  }

  if (caps.fallback) {
    // TODO: return WhisperStt + PiperTts when implemented
    return {
      stt: new StubSttProvider(),
      tts: new StubTtsProvider(),
      llm,
      path: "fallback",
    };
  }

  void env;
  return {
    stt: new StubSttProvider(),
    tts: new StubTtsProvider(),
    llm,
    path: "stub",
  };
}

import type {
  ProviderOption,
  ProviderSelection,
  VoicePath,
} from "@codecall/shared";
import { env, openaiVoiceKey, voiceProvidersConfigured } from "../config.js";
import { CartesiaTtsProvider } from "./cartesia.js";
import { DeepgramSttProvider } from "./deepgram.js";
import { GroqLlmProvider } from "./groq.js";
import { OpenAiCompatibleLlmProvider } from "./openaiCompatible.js";
import { OpenAiTtsProvider } from "./openaiTts.js";
import { PiperTtsProvider } from "./piper.js";
import {
  SarvamSttProvider,
  SarvamTtsProvider,
  createSarvamLlmProvider,
} from "./sarvam.js";
import { StubLlmProvider, StubSttProvider, StubTtsProvider } from "./stub.js";
import type { LlmProvider, SttProvider, TtsProvider } from "./types.js";
import {
  WhisperSttProvider,
  createOpenAiSttProvider,
} from "./whisper.js";

export type ProviderBundle = ProviderSelection & {
  sttProvider: SttProvider;
  ttsProvider: TtsProvider;
  llmProvider: LlmProvider;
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

function normalizeId(id: string): string {
  return id.trim().toLowerCase().replace(/_/g, "-");
}

function resolveOpenAiCompatible(name: string, defaultBase: string): LlmProvider {
  const baseUrl = env.llmBaseUrl || defaultBase;
  const apiKey =
    env.llmApiKey || env.openaiApiKey || env.groqApiKey || "local";
  const model =
    env.llmModel || (name === "openai" ? "gpt-4o-mini" : "llama3.2");
  return new OpenAiCompatibleLlmProvider({
    name,
    baseUrl,
    apiKey,
    model,
  });
}

function makeDeepgram(): SttProvider | null {
  return env.deepgramApiKey
    ? new DeepgramSttProvider(env.deepgramApiKey)
    : null;
}

function makeWhisper(): SttProvider | null {
  return env.whisperUrl ? new WhisperSttProvider(env.whisperUrl) : null;
}

function makeOpenAiStt(): SttProvider | null {
  const key = openaiVoiceKey();
  if (!key) return null;
  return createOpenAiSttProvider(
    key,
    env.openaiBaseUrl || "https://api.openai.com/v1",
  );
}

function makeCartesia(): TtsProvider | null {
  return env.cartesiaApiKey
    ? new CartesiaTtsProvider(
        env.cartesiaApiKey,
        env.cartesiaVoiceId || undefined,
        env.cartesiaModel,
      )
    : null;
}

function makeOpenAiTts(): TtsProvider | null {
  const key = openaiVoiceKey();
  if (!key) return null;
  return new OpenAiTtsProvider(key, {
    baseUrl: env.openaiBaseUrl || undefined,
    model: env.openaiTtsModel,
    voice: env.openaiTtsVoice,
  });
}

function makePiper(): TtsProvider | null {
  return env.piperUrl ? new PiperTtsProvider(env.piperUrl) : null;
}

function makeGroq(): LlmProvider | null {
  return env.groqApiKey
    ? new GroqLlmProvider(env.groqApiKey, env.llmModel)
    : null;
}

function makeOpenAiCompatible(): LlmProvider | null {
  if (!env.llmBaseUrl) return null;
  return resolveOpenAiCompatible("openai_compatible", env.llmBaseUrl);
}

function makeOpenAi(): LlmProvider | null {
  if (!env.llmApiKey && !env.openaiApiKey && !env.llmBaseUrl) return null;
  return resolveOpenAiCompatible("openai", "https://api.openai.com/v1");
}

function makeSarvamLlm(): LlmProvider | null {
  if (!env.sarvamApiKey) return null;
  return createSarvamLlmProvider({
    apiKey: env.sarvamApiKey,
    model: env.sarvamLlmModel || env.llmModel,
    baseUrl: env.sarvamBaseUrl || undefined,
  });
}

function makeSarvamStt(): SttProvider | null {
  if (!env.sarvamApiKey) return null;
  return new SarvamSttProvider(env.sarvamApiKey, {
    baseUrl: env.sarvamBaseUrl || undefined,
    model: env.sarvamSttModel,
    languageCode: env.sarvamLanguageCode,
  });
}

function makeSarvamTts(): TtsProvider | null {
  if (!env.sarvamApiKey) return null;
  return new SarvamTtsProvider(env.sarvamApiKey, {
    baseUrl: env.sarvamBaseUrl || undefined,
    model: env.sarvamTtsModel,
    speaker: env.sarvamTtsSpeaker,
    languageCode: env.sarvamLanguageCode,
  });
}

/** Catalog of every provider this process can offer (configured or not). */
export function listProviderCatalog(): ProviderOption[] {
  const llmLocal = Boolean(env.llmBaseUrl) && isLocalBaseUrl(env.llmBaseUrl);
  return [
    {
      id: "deepgram",
      kind: "stt",
      label: "Deepgram",
      available: Boolean(env.deepgramApiKey),
      pathHint: "hosted",
    },
    {
      id: "openai",
      kind: "stt",
      label: "OpenAI Whisper",
      available: Boolean(openaiVoiceKey()),
      pathHint: "byok",
    },
    {
      id: "sarvam",
      kind: "stt",
      label: "Sarvam Saaras",
      available: Boolean(env.sarvamApiKey),
      pathHint: "byok",
    },
    {
      id: "whisper-http",
      kind: "stt",
      label: "Whisper (HTTP)",
      available: Boolean(env.whisperUrl),
      pathHint: "fallback",
    },
    {
      id: "stub-stt",
      kind: "stt",
      label: "Stub STT",
      available:
        !env.deepgramApiKey && !openaiVoiceKey() && !env.sarvamApiKey && !env.whisperUrl,
      pathHint: "stub",
    },
    {
      id: "cartesia",
      kind: "tts",
      label: "Cartesia",
      available: Boolean(env.cartesiaApiKey),
      pathHint: "hosted",
    },
    {
      id: "openai",
      kind: "tts",
      label: "OpenAI TTS",
      available: Boolean(openaiVoiceKey()),
      pathHint: "byok",
    },
    {
      id: "sarvam",
      kind: "tts",
      label: "Sarvam Bulbul",
      available: Boolean(env.sarvamApiKey),
      pathHint: "byok",
    },
    {
      id: "piper-http",
      kind: "tts",
      label: "Piper (HTTP)",
      available: Boolean(env.piperUrl),
      pathHint: "fallback",
    },
    {
      id: "stub-tts",
      kind: "tts",
      label: "Stub TTS",
      available:
        !env.cartesiaApiKey && !openaiVoiceKey() && !env.sarvamApiKey && !env.piperUrl,
      pathHint: "stub",
    },
    {
      id: "groq",
      kind: "llm",
      label: "Groq",
      available: Boolean(env.groqApiKey),
      pathHint: "hosted",
    },
    {
      id: "openai_compatible",
      kind: "llm",
      label: env.llmBaseUrl
        ? llmLocal
          ? "OpenAI-compatible (local)"
          : "OpenAI-compatible"
        : "OpenAI-compatible",
      available: Boolean(env.llmBaseUrl),
      pathHint: llmLocal ? "local" : "byok",
    },
    {
      id: "openai",
      kind: "llm",
      label: "OpenAI",
      available: Boolean(env.llmApiKey || env.openaiApiKey || env.llmBaseUrl),
      pathHint: "byok",
    },
    {
      id: "sarvam",
      kind: "llm",
      label: "Sarvam",
      available: Boolean(env.sarvamApiKey),
      pathHint: "byok",
    },
    {
      id: "stub-llm",
      kind: "llm",
      label: "Stub LLM",
      available:
        !env.groqApiKey &&
        !env.llmBaseUrl &&
        !env.llmApiKey &&
        !env.openaiApiKey &&
        !env.sarvamApiKey,
      pathHint: "stub",
    },
  ];
}

export function resolveLlm(preferredId?: string): LlmProvider {
  const id = normalizeId(preferredId || env.llmProvider || "groq");

  if (id === "openai-compatible" || id === "openai_compatible") {
    return makeOpenAiCompatible() ?? new StubLlmProvider();
  }
  if (id === "openai") {
    return makeOpenAi() ?? new StubLlmProvider();
  }
  if (id === "sarvam") {
    return makeSarvamLlm() ?? new StubLlmProvider();
  }
  if (id === "stub-llm" || id === "stub") {
    return new StubLlmProvider();
  }
  if (id === "groq") {
    return (
      makeGroq() ??
      makeOpenAiCompatible() ??
      new StubLlmProvider()
    );
  }

  // Unknown id but base URL set → compatible.
  if (env.llmBaseUrl) {
    return resolveOpenAiCompatible(id, env.llmBaseUrl);
  }
  return makeGroq() ?? new StubLlmProvider();
}

export function resolveStt(preferredId?: string): SttProvider {
  const raw = preferredId || env.sttProvider || "auto";
  const id = normalizeId(raw);

  if (id === "deepgram") {
    return makeDeepgram() ?? new StubSttProvider();
  }
  if (id === "openai" || id === "openai-stt") {
    return makeOpenAiStt() ?? new StubSttProvider();
  }
  if (id === "sarvam") {
    return makeSarvamStt() ?? new StubSttProvider();
  }
  if (id === "whisper-http" || id === "whisper") {
    return makeWhisper() ?? new StubSttProvider();
  }
  if (id === "stub-stt" || id === "stub") {
    return new StubSttProvider();
  }

  // auto — hosted → BYOK OpenAI → Sarvam → cold Whisper
  return (
    makeDeepgram() ??
    makeOpenAiStt() ??
    makeSarvamStt() ??
    makeWhisper() ??
    new StubSttProvider()
  );
}

export function resolveTts(preferredId?: string): TtsProvider {
  const raw = preferredId || env.ttsProvider || "auto";
  const id = normalizeId(raw);

  if (id === "cartesia") {
    return makeCartesia() ?? new StubTtsProvider();
  }
  if (id === "openai" || id === "openai-tts") {
    return makeOpenAiTts() ?? new StubTtsProvider();
  }
  if (id === "sarvam") {
    return makeSarvamTts() ?? new StubTtsProvider();
  }
  if (id === "piper-http" || id === "piper") {
    return makePiper() ?? new StubTtsProvider();
  }
  if (id === "stub-tts" || id === "stub") {
    return new StubTtsProvider();
  }

  return (
    makeCartesia() ??
    makeOpenAiTts() ??
    makeSarvamTts() ??
    makePiper() ??
    new StubTtsProvider()
  );
}

function classifyPath(
  stt: SttProvider,
  tts: TtsProvider,
  llm: LlmProvider,
): VoicePath {
  const llmLocal =
    llm.name === "openai_compatible" &&
    Boolean(env.llmBaseUrl) &&
    isLocalBaseUrl(env.llmBaseUrl);
  const voiceByok =
    stt.name === "openai" ||
    tts.name === "openai" ||
    stt.name === "sarvam" ||
    tts.name === "sarvam";
  const llmByok =
    llm.name === "openai_compatible" ||
    llm.name === "openai" ||
    llm.name === "sarvam";

  if (llm.name === "stub-llm") return "stub";

  if (stt.name === "deepgram" && tts.name === "cartesia") {
    if (llmLocal) return "local";
    if (llmByok) return "byok";
    return "hosted";
  }

  if (voiceByok) {
    if (llmLocal) return "local";
    return "byok";
  }

  if (stt.name === "whisper-http" || tts.name === "piper-http") {
    return llmLocal ? "local" : "fallback";
  }

  if (stt.name === "deepgram" || tts.name === "cartesia") {
    if (llmLocal) return "local";
    if (llmByok) return "byok";
    return "hosted";
  }

  if (llmLocal) return "local";
  if (llmByok) return "byok";
  if (
    llm.name === "stub-llm" &&
    stt.name.startsWith("stub") &&
    tts.name.startsWith("stub")
  ) {
    return "stub";
  }
  return "stub";
}

export function resolveProviders(overrides?: {
  stt?: string;
  tts?: string;
  llm?: string;
}): ProviderBundle {
  const sttProvider = resolveStt(overrides?.stt);
  const ttsProvider = resolveTts(overrides?.tts);
  const llmProvider = resolveLlm(overrides?.llm);
  const path = classifyPath(sttProvider, ttsProvider, llmProvider);

  return {
    stt: sttProvider.name,
    tts: ttsProvider.name,
    llm: llmProvider.name,
    path,
    llmModel: env.llmModel,
    sttProvider,
    ttsProvider,
    llmProvider,
  };
}

export function providersSnapshot(overrides?: {
  stt?: string;
  tts?: string;
  llm?: string;
}): {
  selection: ProviderSelection;
  available: ProviderOption[];
  envDefaults: { stt: string; tts: string; llm: string };
  caps: ReturnType<typeof voiceProvidersConfigured>;
} {
  const bundle = resolveProviders(overrides);
  return {
    selection: {
      stt: bundle.stt,
      tts: bundle.tts,
      llm: bundle.llm,
      path: bundle.path,
      llmModel: bundle.llmModel,
    },
    available: listProviderCatalog(),
    envDefaults: {
      stt: env.sttProvider || "auto",
      tts: env.ttsProvider || "auto",
      llm: env.llmProvider || "groq",
    },
    caps: voiceProvidersConfigured(),
  };
}

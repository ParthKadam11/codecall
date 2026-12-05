import type {
  ProviderOption,
  ProviderSelection,
  VoicePath,
} from "@codecall/shared";
import {
  env,
  geminiKey,
  openaiVoiceKey,
  openRouterKey,
  voiceProvidersConfigured,
} from "../config.js";
import { AnthropicLlmProvider } from "./anthropic.js";
import { AssemblyAiSttProvider } from "./assemblyai.js";
import {
  BrowserLiteSttProvider,
  BrowserLiteTtsProvider,
} from "./browserLiteStub.js";
import { CartesiaTtsProvider } from "./cartesia.js";
import { DeepgramSttProvider } from "./deepgram.js";
import { ElevenLabsTtsProvider } from "./elevenlabs.js";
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

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";
const OLLAMA_BASE = "http://127.0.0.1:11434/v1";
const GEMINI_OPENAI_BASE =
  "https://generativelanguage.googleapis.com/v1beta/openai";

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

function resolveOpenAiCompatible(
  name: string,
  defaultBase: string,
  apiKey?: string,
  defaultModel?: string,
): LlmProvider {
  const baseUrl = env.llmBaseUrl || defaultBase;
  const key =
    apiKey ||
    env.llmApiKey ||
    env.openaiApiKey ||
    env.groqApiKey ||
    "local";
  const model =
    env.llmModel ||
    defaultModel ||
    (name === "openai" ? "gpt-4o-mini" : "llama3.2");
  return new OpenAiCompatibleLlmProvider({
    name,
    baseUrl,
    apiKey: key,
    model,
  });
}

function makeDeepgram(): SttProvider | null {
  return env.deepgramApiKey
    ? new DeepgramSttProvider(env.deepgramApiKey)
    : null;
}

function makeAssemblyAi(): SttProvider | null {
  return env.assemblyAiApiKey
    ? new AssemblyAiSttProvider(env.assemblyAiApiKey)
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

function makeElevenLabs(): TtsProvider | null {
  if (!env.elevenLabsApiKey) return null;
  return new ElevenLabsTtsProvider(env.elevenLabsApiKey, {
    voiceId: env.elevenLabsVoiceId,
    modelId: env.elevenLabsModelId,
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

function makeOpenRouter(): LlmProvider | null {
  const key = openRouterKey();
  if (!key) return null;
  return new OpenAiCompatibleLlmProvider({
    name: "openrouter",
    baseUrl: OPENROUTER_BASE,
    apiKey: key,
    model: env.llmModel || "openai/gpt-4o-mini",
    extraHeaders: {
      "HTTP-Referer": "https://codecall.app",
      "X-Title": "CodeCall",
    },
  });
}

function makeOllama(): LlmProvider | null {
  const base = env.llmBaseUrl && isLocalBaseUrl(env.llmBaseUrl)
    ? env.llmBaseUrl
    : OLLAMA_BASE;
  return new OpenAiCompatibleLlmProvider({
    name: "ollama",
    baseUrl: base,
    apiKey: env.llmApiKey || "ollama",
    model: env.llmModel || "llama3.2",
  });
}

function makeAnthropic(): LlmProvider | null {
  if (!env.anthropicApiKey) return null;
  return new AnthropicLlmProvider(
    env.anthropicApiKey,
    env.llmModel || "claude-sonnet-4-5",
  );
}

function makeGemini(): LlmProvider | null {
  const key = geminiKey();
  if (!key) return null;
  return new OpenAiCompatibleLlmProvider({
    name: "gemini",
    baseUrl: GEMINI_OPENAI_BASE,
    apiKey: key,
    model: env.llmModel || "gemini-2.0-flash",
  });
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
      id: "assemblyai",
      kind: "stt",
      label: "AssemblyAI",
      available: Boolean(env.assemblyAiApiKey),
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
      id: "browser-lite",
      kind: "stt",
      label: "Browser Web Speech (Lite)",
      available: true,
      pathHint: "local",
    },
    {
      id: "stub-stt",
      kind: "stt",
      label: "Stub STT",
      available:
        !env.deepgramApiKey &&
        !openaiVoiceKey() &&
        !env.assemblyAiApiKey &&
        !env.sarvamApiKey &&
        !env.whisperUrl,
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
      id: "elevenlabs",
      kind: "tts",
      label: "ElevenLabs",
      available: Boolean(env.elevenLabsApiKey),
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
      id: "browser-lite",
      kind: "tts",
      label: "Browser speechSynthesis (Lite)",
      available: true,
      pathHint: "local",
    },
    {
      id: "stub-tts",
      kind: "tts",
      label: "Stub TTS",
      available:
        !env.cartesiaApiKey &&
        !openaiVoiceKey() &&
        !env.elevenLabsApiKey &&
        !env.sarvamApiKey &&
        !env.piperUrl,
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
      id: "openai",
      kind: "llm",
      label: "OpenAI",
      available: Boolean(env.llmApiKey || env.openaiApiKey || env.llmBaseUrl),
      pathHint: "byok",
    },
    {
      id: "openrouter",
      kind: "llm",
      label: "OpenRouter",
      available: Boolean(openRouterKey()),
      pathHint: "byok",
    },
    {
      id: "ollama",
      kind: "llm",
      label: "Ollama (local)",
      available: true,
      pathHint: "local",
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
      id: "anthropic",
      kind: "llm",
      label: "Anthropic",
      available: Boolean(env.anthropicApiKey),
      pathHint: "byok",
    },
    {
      id: "gemini",
      kind: "llm",
      label: "Gemini",
      available: Boolean(geminiKey()),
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
        !env.anthropicApiKey &&
        !geminiKey() &&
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
  if (id === "openrouter") {
    return makeOpenRouter() ?? new StubLlmProvider();
  }
  if (id === "ollama") {
    return makeOllama() ?? new StubLlmProvider();
  }
  if (id === "anthropic") {
    return makeAnthropic() ?? new StubLlmProvider();
  }
  if (id === "gemini") {
    return makeGemini() ?? new StubLlmProvider();
  }
  if (id === "sarvam") {
    return makeSarvamLlm() ?? new StubLlmProvider();
  }
  if (id === "stub-llm" || id === "stub") {
    return new StubLlmProvider();
  }
  if (id === "groq") {
    return (
      makeGroq() ?? makeOpenAiCompatible() ?? new StubLlmProvider()
    );
  }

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
  if (id === "assemblyai" || id === "assembly-ai") {
    return makeAssemblyAi() ?? new StubSttProvider();
  }
  if (id === "sarvam") {
    return makeSarvamStt() ?? new StubSttProvider();
  }
  if (id === "whisper-http" || id === "whisper") {
    return makeWhisper() ?? new StubSttProvider();
  }
  if (id === "browser-lite" || id === "browser") {
    return new BrowserLiteSttProvider();
  }
  if (id === "stub-stt" || id === "stub") {
    return new StubSttProvider();
  }

  return (
    makeDeepgram() ??
    makeOpenAiStt() ??
    makeAssemblyAi() ??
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
  if (id === "elevenlabs" || id === "eleven-labs") {
    return makeElevenLabs() ?? new StubTtsProvider();
  }
  if (id === "sarvam") {
    return makeSarvamTts() ?? new StubTtsProvider();
  }
  if (id === "piper-http" || id === "piper") {
    return makePiper() ?? new StubTtsProvider();
  }
  if (id === "browser-lite" || id === "browser") {
    return new BrowserLiteTtsProvider();
  }
  if (id === "stub-tts" || id === "stub") {
    return new StubTtsProvider();
  }

  return (
    makeCartesia() ??
    makeOpenAiTts() ??
    makeElevenLabs() ??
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
  if (stt.name === "browser-lite" || tts.name === "browser-lite") {
    return "local";
  }

  const llmLocal =
    (llm.name === "openai_compatible" &&
      Boolean(env.llmBaseUrl) &&
      isLocalBaseUrl(env.llmBaseUrl)) ||
    llm.name === "ollama";
  const voiceByok =
    stt.name === "openai" ||
    tts.name === "openai" ||
    stt.name === "sarvam" ||
    tts.name === "sarvam" ||
    stt.name === "assemblyai" ||
    tts.name === "elevenlabs";
  const llmByok =
    llm.name === "openai_compatible" ||
    llm.name === "openai" ||
    llm.name === "openrouter" ||
    llm.name === "anthropic" ||
    llm.name === "gemini" ||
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

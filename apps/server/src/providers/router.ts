import type {
  ProviderOption,
  ProviderSelection,
  VoicePath,
} from "@codecall/shared";
import { voiceProvidersConfigured } from "../config.js";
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
  pe,
  peGeminiKey,
  peOpenaiVoiceKey,
  peOpenRouterKey,
  type SessionVault,
  baseProviderEnv,
  mergeProviderEnv,
  withProviderEnv,
} from "./providerEnv.js";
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

/** When LLM is on auto, ignore a pinned model id — each maker uses its own default. */
function effectiveLlmModel(fallback: string): string {
  const pref = normalizeId(pe().llmProvider || "auto");
  if (pref === "auto" || !pref) return fallback;
  return (pe().llmModel || "").trim() || fallback;
}

function resolveOpenAiCompatible(
  name: string,
  defaultBase: string,
  apiKey?: string,
  defaultModel?: string,
): LlmProvider {
  const baseUrl = pe().llmBaseUrl || defaultBase;
  const key =
    apiKey ||
    pe().llmApiKey ||
    pe().openaiApiKey ||
    pe().groqApiKey ||
    "local";
  const model = effectiveLlmModel(
    defaultModel || (name === "openai" ? "gpt-4o-mini" : "llama3.2"),
  );
  return new OpenAiCompatibleLlmProvider({
    name,
    baseUrl,
    apiKey: key,
    model,
  });
}

function makeDeepgram(): SttProvider | null {
  return pe().deepgramApiKey
    ? new DeepgramSttProvider(pe().deepgramApiKey)
    : null;
}

function makeAssemblyAi(): SttProvider | null {
  return pe().assemblyAiApiKey
    ? new AssemblyAiSttProvider(pe().assemblyAiApiKey)
    : null;
}

function makeWhisper(): SttProvider | null {
  return pe().whisperUrl ? new WhisperSttProvider(pe().whisperUrl) : null;
}

function makeOpenAiStt(): SttProvider | null {
  const key = peOpenaiVoiceKey();
  if (!key) return null;
  return createOpenAiSttProvider(
    key,
    pe().openaiBaseUrl || "https://api.openai.com/v1",
  );
}

function makeCartesia(): TtsProvider | null {
  return pe().cartesiaApiKey
    ? new CartesiaTtsProvider(
        pe().cartesiaApiKey,
        pe().cartesiaVoiceId || undefined,
        pe().cartesiaModel,
      )
    : null;
}

function makeOpenAiTts(): TtsProvider | null {
  const key = peOpenaiVoiceKey();
  if (!key) return null;
  return new OpenAiTtsProvider(key, {
    baseUrl: pe().openaiBaseUrl || undefined,
    model: pe().openaiTtsModel,
    voice: pe().openaiTtsVoice,
  });
}

function makeElevenLabs(): TtsProvider | null {
  if (!pe().elevenLabsApiKey) return null;
  return new ElevenLabsTtsProvider(pe().elevenLabsApiKey, {
    voiceId: pe().elevenLabsVoiceId,
    modelId: pe().elevenLabsModelId,
  });
}

function makePiper(): TtsProvider | null {
  return pe().piperUrl ? new PiperTtsProvider(pe().piperUrl) : null;
}

function makeGroq(): LlmProvider | null {
  return pe().groqApiKey
    ? new GroqLlmProvider(
        pe().groqApiKey,
        effectiveLlmModel("openai/gpt-oss-20b"),
      )
    : null;
}

function makeOpenAiCompatible(): LlmProvider | null {
  if (!pe().llmBaseUrl) return null;
  return resolveOpenAiCompatible("openai_compatible", pe().llmBaseUrl);
}

function makeOpenAi(): LlmProvider | null {
  if (!pe().llmApiKey && !pe().openaiApiKey && !pe().llmBaseUrl) return null;
  return resolveOpenAiCompatible("openai", "https://api.openai.com/v1");
}

function makeOpenRouter(): LlmProvider | null {
  const key = peOpenRouterKey();
  if (!key) return null;
  return new OpenAiCompatibleLlmProvider({
    name: "openrouter",
    baseUrl: OPENROUTER_BASE,
    apiKey: key,
    model: effectiveLlmModel("openai/gpt-4o-mini"),
    extraHeaders: {
      "HTTP-Referer": "https://codecall.app",
      "X-Title": "CodeCall",
    },
  });
}

function makeOllama(): LlmProvider | null {
  const base = pe().llmBaseUrl && isLocalBaseUrl(pe().llmBaseUrl)
    ? pe().llmBaseUrl
    : OLLAMA_BASE;
  return new OpenAiCompatibleLlmProvider({
    name: "ollama",
    baseUrl: base,
    apiKey: pe().llmApiKey || "ollama",
    model: effectiveLlmModel("llama3.2"),
  });
}

function makeAnthropic(): LlmProvider | null {
  if (!pe().anthropicApiKey) return null;
  return new AnthropicLlmProvider(
    pe().anthropicApiKey,
    effectiveLlmModel("claude-sonnet-4-5"),
  );
}

function makeGemini(): LlmProvider | null {
  const key = peGeminiKey();
  if (!key) return null;
  return new OpenAiCompatibleLlmProvider({
    name: "gemini",
    baseUrl: GEMINI_OPENAI_BASE,
    apiKey: key,
    model: effectiveLlmModel("gemini-2.0-flash"),
  });
}

function makeSarvamLlm(): LlmProvider | null {
  if (!pe().sarvamApiKey) return null;
  return createSarvamLlmProvider({
    apiKey: pe().sarvamApiKey,
    model: pe().sarvamLlmModel || pe().llmModel,
    baseUrl: pe().sarvamBaseUrl || undefined,
  });
}

function makeSarvamStt(): SttProvider | null {
  if (!pe().sarvamApiKey) return null;
  return new SarvamSttProvider(pe().sarvamApiKey, {
    baseUrl: pe().sarvamBaseUrl || undefined,
    model: pe().sarvamSttModel,
    languageCode: pe().sarvamLanguageCode,
  });
}

function makeSarvamTts(): TtsProvider | null {
  if (!pe().sarvamApiKey) return null;
  return new SarvamTtsProvider(pe().sarvamApiKey, {
    baseUrl: pe().sarvamBaseUrl || undefined,
    model: pe().sarvamTtsModel,
    speaker: pe().sarvamTtsSpeaker,
    languageCode: pe().sarvamLanguageCode,
  });
}

/**
 * Catalog of providers.
 * `offerByok: true` (session WS) marks key-gated vendors available so users can
 * pick them and supply credentials via set_credentials.
 */
export function listProviderCatalog(opts?: {
  offerByok?: boolean;
}): ProviderOption[] {
  const byok = Boolean(opts?.offerByok);
  const keyed = (configured: boolean) => byok || configured;
  const llmLocal = Boolean(pe().llmBaseUrl) && isLocalBaseUrl(pe().llmBaseUrl);
  const hasStt =
    Boolean(pe().deepgramApiKey) ||
    Boolean(peOpenaiVoiceKey()) ||
    Boolean(pe().assemblyAiApiKey) ||
    Boolean(pe().sarvamApiKey) ||
    Boolean(pe().whisperUrl);
  const hasTts =
    Boolean(pe().cartesiaApiKey) ||
    Boolean(peOpenaiVoiceKey()) ||
    Boolean(pe().elevenLabsApiKey) ||
    Boolean(pe().sarvamApiKey) ||
    Boolean(pe().piperUrl);
  const hasLlm =
    Boolean(pe().groqApiKey) ||
    Boolean(pe().llmBaseUrl) ||
    Boolean(pe().llmApiKey) ||
    Boolean(pe().openaiApiKey) ||
    Boolean(pe().anthropicApiKey) ||
    Boolean(peGeminiKey()) ||
    Boolean(pe().sarvamApiKey);
  return [
    {
      id: "auto",
      kind: "stt",
      label: "Auto",
      available: true,
      pathHint: "hosted",
    },
    {
      id: "deepgram",
      kind: "stt",
      label: "Deepgram",
      available: keyed(Boolean(pe().deepgramApiKey)),
      pathHint: "hosted",
    },
    {
      id: "openai",
      kind: "stt",
      label: "OpenAI Whisper",
      available: keyed(Boolean(peOpenaiVoiceKey())),
      pathHint: "byok",
    },
    {
      id: "assemblyai",
      kind: "stt",
      label: "AssemblyAI",
      available: keyed(Boolean(pe().assemblyAiApiKey)),
      pathHint: "byok",
    },
    {
      id: "sarvam",
      kind: "stt",
      label: "Sarvam Saaras",
      available: keyed(Boolean(pe().sarvamApiKey)),
      pathHint: "byok",
    },
    {
      id: "whisper-http",
      kind: "stt",
      label: "Whisper (HTTP)",
      available: keyed(Boolean(pe().whisperUrl)),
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
      available: !byok && !hasStt,
      pathHint: "stub",
    },
    {
      id: "auto",
      kind: "tts",
      label: "Auto",
      available: true,
      pathHint: "hosted",
    },
    {
      id: "cartesia",
      kind: "tts",
      label: "Cartesia",
      available: keyed(Boolean(pe().cartesiaApiKey)),
      pathHint: "hosted",
    },
    {
      id: "openai",
      kind: "tts",
      label: "OpenAI TTS",
      available: keyed(Boolean(peOpenaiVoiceKey())),
      pathHint: "byok",
    },
    {
      id: "elevenlabs",
      kind: "tts",
      label: "ElevenLabs",
      available: keyed(Boolean(pe().elevenLabsApiKey)),
      pathHint: "byok",
    },
    {
      id: "sarvam",
      kind: "tts",
      label: "Sarvam Bulbul",
      available: keyed(Boolean(pe().sarvamApiKey)),
      pathHint: "byok",
    },
    {
      id: "piper-http",
      kind: "tts",
      label: "Piper (HTTP)",
      available: keyed(Boolean(pe().piperUrl)),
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
      available: !byok && !hasTts,
      pathHint: "stub",
    },
    {
      id: "auto",
      kind: "llm",
      label: "Auto",
      available: true,
      pathHint: "hosted",
    },
    {
      id: "groq",
      kind: "llm",
      label: "Groq",
      available: keyed(Boolean(pe().groqApiKey)),
      pathHint: "hosted",
    },
    {
      id: "openai",
      kind: "llm",
      label: "OpenAI",
      available: keyed(
        Boolean(pe().llmApiKey || pe().openaiApiKey || pe().llmBaseUrl),
      ),
      pathHint: "byok",
    },
    {
      id: "openrouter",
      kind: "llm",
      label: "OpenRouter",
      available: keyed(Boolean(peOpenRouterKey())),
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
      label: pe().llmBaseUrl
        ? llmLocal
          ? "OpenAI-compatible (local)"
          : "OpenAI-compatible"
        : "OpenAI-compatible",
      available: keyed(Boolean(pe().llmBaseUrl)),
      pathHint: llmLocal ? "local" : "byok",
    },
    {
      id: "anthropic",
      kind: "llm",
      label: "Anthropic",
      available: keyed(Boolean(pe().anthropicApiKey)),
      pathHint: "byok",
    },
    {
      id: "gemini",
      kind: "llm",
      label: "Gemini",
      available: keyed(Boolean(peGeminiKey())),
      pathHint: "byok",
    },
    {
      id: "sarvam",
      kind: "llm",
      label: "Sarvam",
      available: keyed(Boolean(pe().sarvamApiKey)),
      pathHint: "byok",
    },
    {
      id: "stub-llm",
      kind: "llm",
      label: "Stub LLM",
      available: !byok && !hasLlm,
      pathHint: "stub",
    },
  ];
}

function autoLlm(): LlmProvider {
  return (
    makeGroq() ??
    makeOpenAi() ??
    makeOpenRouter() ??
    makeAnthropic() ??
    makeGemini() ??
    makeOpenAiCompatible() ??
    makeSarvamLlm() ??
    new StubLlmProvider()
  );
}

export function resolveLlm(preferredId?: string): LlmProvider {
  const id = normalizeId(preferredId || pe().llmProvider || "auto");

  if (id === "auto" || !id) {
    return autoLlm();
  }
  if (id === "openai-compatible" || id === "openai_compatible") {
    return makeOpenAiCompatible() ?? autoLlm();
  }
  if (id === "openai") {
    return makeOpenAi() ?? autoLlm();
  }
  if (id === "openrouter") {
    return makeOpenRouter() ?? autoLlm();
  }
  if (id === "ollama") {
    return makeOllama() ?? autoLlm();
  }
  if (id === "anthropic") {
    return makeAnthropic() ?? autoLlm();
  }
  if (id === "gemini") {
    return makeGemini() ?? autoLlm();
  }
  if (id === "sarvam") {
    return makeSarvamLlm() ?? autoLlm();
  }
  if (id === "stub-llm" || id === "stub") {
    return new StubLlmProvider();
  }
  if (id === "groq") {
    return makeGroq() ?? autoLlm();
  }

  if (pe().llmBaseUrl) {
    return resolveOpenAiCompatible(id, pe().llmBaseUrl);
  }
  return autoLlm();
}

function autoStt(): SttProvider {
  return (
    makeDeepgram() ??
    makeOpenAiStt() ??
    makeAssemblyAi() ??
    makeSarvamStt() ??
    makeWhisper() ??
    new StubSttProvider()
  );
}

function autoTts(): TtsProvider {
  return (
    makeCartesia() ??
    makeOpenAiTts() ??
    makeElevenLabs() ??
    makeSarvamTts() ??
    makePiper() ??
    new StubTtsProvider()
  );
}

export function resolveStt(preferredId?: string): SttProvider {
  const raw = preferredId || pe().sttProvider || "auto";
  const id = normalizeId(raw);

  if (id === "browser-lite" || id === "browser") {
    return new BrowserLiteSttProvider();
  }
  if (id === "stub-stt" || id === "stub") {
    return new StubSttProvider();
  }
  if (id === "deepgram") {
    return makeDeepgram() ?? autoStt();
  }
  if (id === "openai" || id === "openai-stt") {
    return makeOpenAiStt() ?? autoStt();
  }
  if (id === "assemblyai" || id === "assembly-ai") {
    return makeAssemblyAi() ?? autoStt();
  }
  if (id === "sarvam") {
    return makeSarvamStt() ?? autoStt();
  }
  if (id === "whisper-http" || id === "whisper") {
    return makeWhisper() ?? autoStt();
  }

  return autoStt();
}

export function resolveTts(preferredId?: string): TtsProvider {
  const raw = preferredId || pe().ttsProvider || "auto";
  const id = normalizeId(raw);

  if (id === "browser-lite" || id === "browser") {
    return new BrowserLiteTtsProvider();
  }
  if (id === "stub-tts" || id === "stub") {
    return new StubTtsProvider();
  }
  if (id === "cartesia") {
    return makeCartesia() ?? autoTts();
  }
  if (id === "openai" || id === "openai-tts") {
    return makeOpenAiTts() ?? autoTts();
  }
  if (id === "elevenlabs" || id === "eleven-labs") {
    return makeElevenLabs() ?? autoTts();
  }
  if (id === "sarvam") {
    return makeSarvamTts() ?? autoTts();
  }
  if (id === "piper-http" || id === "piper") {
    return makePiper() ?? autoTts();
  }

  return autoTts();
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
      Boolean(pe().llmBaseUrl) &&
      isLocalBaseUrl(pe().llmBaseUrl)) ||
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

export function resolveProviders(
  overrides?: {
    stt?: string;
    tts?: string;
    llm?: string;
  },
  vault?: SessionVault,
): ProviderBundle {
  const run = () => {
    const sttProvider = resolveStt(overrides?.stt);
    const ttsProvider = resolveTts(overrides?.tts);
    const llmProvider = resolveLlm(overrides?.llm);
    const path = classifyPath(sttProvider, ttsProvider, llmProvider);

    return {
      stt: sttProvider.name,
      tts: ttsProvider.name,
      llm: llmProvider.name,
      path,
      llmModel: pe().llmModel,
      sttProvider,
      ttsProvider,
      llmProvider,
    };
  };

  if (!vault) return run();
  const merged = mergeProviderEnv(baseProviderEnv(), vault);
  return withProviderEnv(merged, run);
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
      stt: pe().sttProvider || "auto",
      tts: pe().ttsProvider || "auto",
      llm: pe().llmProvider || "auto",
    },
    caps: voiceProvidersConfigured(),
  };
}

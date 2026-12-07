import { AsyncLocalStorage } from "node:async_hooks";
import type { SecretSettingKey } from "@codecall/shared";
import { env } from "../config.js";

/** Fields the provider router reads when building STT/TTS/LLM clients. */
export type ProviderEnv = {
  githubToken: string;
  groqApiKey: string;
  openaiApiKey: string;
  anthropicApiKey: string;
  geminiApiKey: string;
  sarvamApiKey: string;
  sarvamBaseUrl: string;
  sarvamLlmModel: string;
  sarvamSttModel: string;
  sarvamTtsModel: string;
  sarvamTtsSpeaker: string;
  sarvamLanguageCode: string;
  llmProvider: string;
  llmModel: string;
  llmBaseUrl: string;
  llmApiKey: string;
  sttProvider: string;
  ttsProvider: string;
  deepgramApiKey: string;
  cartesiaApiKey: string;
  cartesiaVoiceId: string;
  cartesiaModel: string;
  openaiTtsModel: string;
  openaiTtsVoice: string;
  openaiBaseUrl: string;
  assemblyAiApiKey: string;
  elevenLabsApiKey: string;
  elevenLabsVoiceId: string;
  elevenLabsModelId: string;
  whisperUrl: string;
  piperUrl: string;
};

/** Per-WebSocket BYOK vault — never written to disk. */
export type SessionVault = {
  secrets: Partial<Record<SecretSettingKey, string>>;
  values: Partial<{
    llmProvider: string;
    llmModel: string;
    llmBaseUrl: string;
    sttProvider: string;
    ttsProvider: string;
    cartesiaVoiceId: string;
    cartesiaModel: string;
    openaiBaseUrl: string;
    openaiTtsModel: string;
    openaiTtsVoice: string;
    sarvamBaseUrl: string;
    sarvamLlmModel: string;
    sarvamSttModel: string;
    sarvamTtsModel: string;
    sarvamTtsSpeaker: string;
    sarvamLanguageCode: string;
    elevenLabsVoiceId: string;
    elevenLabsModelId: string;
    whisperUrl: string;
    piperUrl: string;
  }>;
};

const als = new AsyncLocalStorage<ProviderEnv>();

export function baseProviderEnv(): ProviderEnv {
  return {
    githubToken: env.githubToken,
    groqApiKey: env.groqApiKey,
    openaiApiKey: env.openaiApiKey,
    anthropicApiKey: env.anthropicApiKey,
    geminiApiKey: env.geminiApiKey,
    sarvamApiKey: env.sarvamApiKey,
    sarvamBaseUrl: env.sarvamBaseUrl,
    sarvamLlmModel: env.sarvamLlmModel,
    sarvamSttModel: env.sarvamSttModel,
    sarvamTtsModel: env.sarvamTtsModel,
    sarvamTtsSpeaker: env.sarvamTtsSpeaker,
    sarvamLanguageCode: env.sarvamLanguageCode,
    llmProvider: env.llmProvider,
    llmModel: env.llmModel,
    llmBaseUrl: env.llmBaseUrl,
    llmApiKey: env.llmApiKey,
    sttProvider: env.sttProvider,
    ttsProvider: env.ttsProvider,
    deepgramApiKey: env.deepgramApiKey,
    cartesiaApiKey: env.cartesiaApiKey,
    cartesiaVoiceId: env.cartesiaVoiceId,
    cartesiaModel: env.cartesiaModel,
    openaiTtsModel: env.openaiTtsModel,
    openaiTtsVoice: env.openaiTtsVoice,
    openaiBaseUrl: env.openaiBaseUrl,
    assemblyAiApiKey: env.assemblyAiApiKey,
    elevenLabsApiKey: env.elevenLabsApiKey,
    elevenLabsVoiceId: env.elevenLabsVoiceId,
    elevenLabsModelId: env.elevenLabsModelId,
    whisperUrl: env.whisperUrl,
    piperUrl: env.piperUrl,
  };
}

export function emptySessionVault(): SessionVault {
  return { secrets: {}, values: {} };
}

export function wipeSessionVault(vault: SessionVault): void {
  for (const key of Object.keys(vault.secrets)) {
    delete vault.secrets[key as SecretSettingKey];
  }
  for (const key of Object.keys(vault.values)) {
    delete vault.values[key as keyof SessionVault["values"]];
  }
}

function nonEmpty(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const t = value.trim();
  return t ? t : undefined;
}

export function mergeProviderEnv(
  base: ProviderEnv,
  vault: SessionVault,
): ProviderEnv {
  const next: ProviderEnv = { ...base };
  const s = vault.secrets;
  const v = vault.values;

  // Only overlay real keys — ignore blank/whitespace so a bad paste cannot
  // wipe a working hosted key with "" / "  ".
  const githubToken = nonEmpty(s.githubToken);
  const groqApiKey = nonEmpty(s.groqApiKey);
  const openaiApiKey = nonEmpty(s.openaiApiKey);
  const anthropicApiKey = nonEmpty(s.anthropicApiKey);
  const geminiApiKey = nonEmpty(s.geminiApiKey);
  const llmApiKey = nonEmpty(s.llmApiKey);
  const deepgramApiKey = nonEmpty(s.deepgramApiKey);
  const cartesiaApiKey = nonEmpty(s.cartesiaApiKey);
  const sarvamApiKey = nonEmpty(s.sarvamApiKey);
  const assemblyAiApiKey = nonEmpty(s.assemblyAiApiKey);
  const elevenLabsApiKey = nonEmpty(s.elevenLabsApiKey);

  if (githubToken !== undefined) next.githubToken = githubToken;
  if (groqApiKey !== undefined) next.groqApiKey = groqApiKey;
  if (openaiApiKey !== undefined) next.openaiApiKey = openaiApiKey;
  if (anthropicApiKey !== undefined) next.anthropicApiKey = anthropicApiKey;
  if (geminiApiKey !== undefined) next.geminiApiKey = geminiApiKey;
  if (llmApiKey !== undefined) next.llmApiKey = llmApiKey;
  if (deepgramApiKey !== undefined) next.deepgramApiKey = deepgramApiKey;
  if (cartesiaApiKey !== undefined) next.cartesiaApiKey = cartesiaApiKey;
  if (sarvamApiKey !== undefined) next.sarvamApiKey = sarvamApiKey;
  if (assemblyAiApiKey !== undefined) next.assemblyAiApiKey = assemblyAiApiKey;
  if (elevenLabsApiKey !== undefined) next.elevenLabsApiKey = elevenLabsApiKey;

  if (v.llmProvider !== undefined) {
    next.llmProvider = v.llmProvider.toLowerCase();
  }
  if (v.llmModel !== undefined) next.llmModel = v.llmModel;
  if (v.llmBaseUrl !== undefined) next.llmBaseUrl = v.llmBaseUrl;
  if (v.sttProvider !== undefined) {
    next.sttProvider = v.sttProvider.toLowerCase();
  }
  if (v.ttsProvider !== undefined) {
    next.ttsProvider = v.ttsProvider.toLowerCase();
  }
  if (v.cartesiaVoiceId !== undefined) next.cartesiaVoiceId = v.cartesiaVoiceId;
  if (v.cartesiaModel !== undefined) next.cartesiaModel = v.cartesiaModel;
  if (v.openaiBaseUrl !== undefined) next.openaiBaseUrl = v.openaiBaseUrl;
  if (v.openaiTtsModel !== undefined) next.openaiTtsModel = v.openaiTtsModel;
  if (v.openaiTtsVoice !== undefined) next.openaiTtsVoice = v.openaiTtsVoice;
  if (v.sarvamBaseUrl !== undefined) next.sarvamBaseUrl = v.sarvamBaseUrl;
  if (v.sarvamLlmModel !== undefined) next.sarvamLlmModel = v.sarvamLlmModel;
  if (v.sarvamSttModel !== undefined) next.sarvamSttModel = v.sarvamSttModel;
  if (v.sarvamTtsModel !== undefined) next.sarvamTtsModel = v.sarvamTtsModel;
  if (v.sarvamTtsSpeaker !== undefined) {
    next.sarvamTtsSpeaker = v.sarvamTtsSpeaker;
  }
  if (v.sarvamLanguageCode !== undefined) {
    next.sarvamLanguageCode = v.sarvamLanguageCode;
  }
  if (v.elevenLabsVoiceId !== undefined) {
    next.elevenLabsVoiceId = v.elevenLabsVoiceId;
  }
  if (v.elevenLabsModelId !== undefined) {
    next.elevenLabsModelId = v.elevenLabsModelId;
  }
  if (v.whisperUrl !== undefined) next.whisperUrl = v.whisperUrl;
  if (v.piperUrl !== undefined) next.piperUrl = v.piperUrl;

  return next;
}

export function withProviderEnv<T>(e: ProviderEnv, fn: () => T): T {
  return als.run(e, fn);
}

/** Active provider env (session overlay) or process defaults. */
export function pe(): ProviderEnv {
  return als.getStore() ?? baseProviderEnv();
}

export function peOpenRouterKey(e: ProviderEnv = pe()): string {
  return e.llmApiKey || e.openaiApiKey;
}

export function peGeminiKey(e: ProviderEnv = pe()): string {
  return e.geminiApiKey || e.llmApiKey;
}

export function peOpenaiVoiceKey(e: ProviderEnv = pe()): string {
  return e.llmApiKey || e.openaiApiKey;
}

export function maskSecret(value: string): { set: boolean; hint?: string } {
  if (!value) return { set: false };
  const hint = value.length <= 4 ? "••••" : `…${value.slice(-4)}`;
  return { set: true, hint };
}

export function sessionCredentialsView(vault: SessionVault, e: ProviderEnv) {
  return {
    secrets: {
      githubToken: maskSecret(e.githubToken),
      groqApiKey: maskSecret(e.groqApiKey),
      openaiApiKey: maskSecret(e.openaiApiKey),
      anthropicApiKey: maskSecret(e.anthropicApiKey),
      geminiApiKey: maskSecret(e.geminiApiKey),
      llmApiKey: maskSecret(e.llmApiKey),
      deepgramApiKey: maskSecret(e.deepgramApiKey),
      cartesiaApiKey: maskSecret(e.cartesiaApiKey),
      sarvamApiKey: maskSecret(e.sarvamApiKey),
      assemblyAiApiKey: maskSecret(e.assemblyAiApiKey),
      elevenLabsApiKey: maskSecret(e.elevenLabsApiKey),
    },
    values: {
      llmProvider: e.llmProvider,
      llmModel: e.llmModel,
      llmBaseUrl: e.llmBaseUrl,
      sttProvider: e.sttProvider,
      ttsProvider: e.ttsProvider,
      cartesiaVoiceId: e.cartesiaVoiceId,
      cartesiaModel: e.cartesiaModel,
      openaiBaseUrl: e.openaiBaseUrl,
      openaiTtsModel: e.openaiTtsModel,
      openaiTtsVoice: e.openaiTtsVoice,
      sarvamBaseUrl: e.sarvamBaseUrl,
      sarvamLlmModel: e.sarvamLlmModel,
      sarvamSttModel: e.sarvamSttModel,
      sarvamTtsModel: e.sarvamTtsModel,
      sarvamTtsSpeaker: e.sarvamTtsSpeaker,
      sarvamLanguageCode: e.sarvamLanguageCode,
      elevenLabsVoiceId: e.elevenLabsVoiceId,
      elevenLabsModelId: e.elevenLabsModelId,
      whisperUrl: e.whisperUrl,
      piperUrl: e.piperUrl,
    },
    ready: {
      llm: !!(
        e.groqApiKey ||
        e.openaiApiKey ||
        e.llmApiKey ||
        e.anthropicApiKey ||
        e.geminiApiKey ||
        e.sarvamApiKey ||
        e.llmBaseUrl ||
        e.llmProvider === "ollama"
      ),
      voice: !!(
        (e.deepgramApiKey ||
          peOpenaiVoiceKey(e) ||
          e.assemblyAiApiKey ||
          e.sarvamApiKey ||
          e.whisperUrl) &&
        (e.cartesiaApiKey ||
          peOpenaiVoiceKey(e) ||
          e.elevenLabsApiKey ||
          e.sarvamApiKey ||
          e.piperUrl)
      ),
    },
    /** True when this session supplied at least one secret (vs operator env only). */
    sessionScoped: Object.keys(vault.secrets).length > 0,
  };
}

/**
 * Keep provider pins aligned with keys actually present so a pasted Groq key
 * still works even if the UI left llmProvider=anthropic (etc.) from an old draft.
 */
export function normalizeVaultProviders(vault: SessionVault): void {
  const s = vault.secrets;
  const v = vault.values;
  const has = (...keys: Array<keyof typeof s | "llmBaseUrl" | "whisperUrl" | "piperUrl">) =>
    keys.some((k) => {
      if (k === "llmBaseUrl") return Boolean(nonEmpty(v.llmBaseUrl));
      if (k === "whisperUrl") return Boolean(nonEmpty(v.whisperUrl));
      if (k === "piperUrl") return Boolean(nonEmpty(v.piperUrl));
      return Boolean(nonEmpty(s[k as SecretSettingKey]));
    });

  const llm = (v.llmProvider || "auto").toLowerCase();
  const llmOk =
    llm === "auto" ||
    llm === "ollama" ||
    (llm === "groq" && has("groqApiKey")) ||
    (llm === "openai" && has("openaiApiKey", "llmApiKey", "llmBaseUrl")) ||
    (llm === "openrouter" && has("llmApiKey", "openaiApiKey")) ||
    (llm === "openai_compatible" && has("llmBaseUrl")) ||
    (llm === "anthropic" && has("anthropicApiKey")) ||
    (llm === "gemini" && has("geminiApiKey", "llmApiKey")) ||
    (llm === "sarvam" && has("sarvamApiKey"));
  if (!llmOk) {
    v.llmProvider = "auto";
    delete v.llmModel;
  }

  const stt = (v.sttProvider || "auto").toLowerCase();
  const sttOk =
    stt === "auto" ||
    stt === "browser_lite" ||
    (stt === "deepgram" && has("deepgramApiKey")) ||
    (stt === "openai" && has("openaiApiKey", "llmApiKey")) ||
    (stt === "assemblyai" && has("assemblyAiApiKey")) ||
    (stt === "sarvam" && has("sarvamApiKey")) ||
    (stt === "whisper_http" && has("whisperUrl"));
  if (!sttOk) v.sttProvider = "auto";

  const tts = (v.ttsProvider || "auto").toLowerCase();
  const ttsOk =
    tts === "auto" ||
    tts === "browser_lite" ||
    (tts === "cartesia" && has("cartesiaApiKey")) ||
    (tts === "openai" && has("openaiApiKey", "llmApiKey")) ||
    (tts === "elevenlabs" && has("elevenLabsApiKey")) ||
    (tts === "sarvam" && has("sarvamApiKey")) ||
    (tts === "piper_http" && has("piperUrl"));
  if (!ttsOk) v.ttsProvider = "auto";

  if ((v.llmProvider || "auto").toLowerCase() === "auto") {
    delete v.llmModel;
  }
}

export function applyVaultPatch(
  vault: SessionVault,
  patch: {
    secrets?: Partial<Record<SecretSettingKey, string>>;
    values?: SessionVault["values"];
    clear?: boolean;
  },
): void {
  if (patch.clear) {
    wipeSessionVault(vault);
  }
  if (patch.secrets) {
    for (const [key, value] of Object.entries(patch.secrets)) {
      if (value === undefined) continue;
      const k = key as SecretSettingKey;
      const trimmed = value.trim();
      if (trimmed === "") {
        delete vault.secrets[k];
      } else {
        vault.secrets[k] = trimmed;
      }
    }
  }
  if (patch.values) {
    for (const [key, value] of Object.entries(patch.values)) {
      if (value === undefined) continue;
      const k = key as keyof SessionVault["values"];
      const trimmed = value.trim();
      if (trimmed === "") {
        delete vault.values[k];
      } else {
        vault.values[k] = trimmed;
      }
    }
  }
  normalizeVaultProviders(vault);
}

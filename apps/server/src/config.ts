import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";

loadEnv({ path: resolve(process.cwd(), "../../.env") });
loadEnv();

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw == null || raw === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: num("PORT", 8787),
  host: process.env.HOST ?? "0.0.0.0",
  logLevel: process.env.LOG_LEVEL ?? "info",
  dataDir: process.env.DATA_DIR ?? "./data",
  /**
   * Bearer token for PUT /api/settings.
   * Required in production; optional in development (open writes if unset).
   */
  adminToken: process.env.ADMIN_TOKEN ?? "",
  /** Comma-separated origins, or `*` / empty for reflect-all (dev). */
  corsOrigin: process.env.CORS_ORIGIN ?? "",
  voiceDailyBudgetUsd: num("VOICE_DAILY_BUDGET_USD", 5),
  llmDailyBudgetUsd: num("LLM_DAILY_BUDGET_USD", 5),
  maxConcurrentVoiceSessions: num("MAX_CONCURRENT_VOICE_SESSIONS", 2),
  maxCallDurationSec: num("MAX_CALL_DURATION_SEC", 300),
  repoCacheMaxGb: num("REPO_CACHE_MAX_GB", 4),
  repoCacheTtlDays: num("REPO_CACHE_TTL_DAYS", 14),
  githubToken: process.env.GITHUB_TOKEN ?? "",
  groqApiKey: process.env.GROQ_API_KEY ?? "",
  openaiApiKey: process.env.OPENAI_API_KEY ?? "",
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  sarvamApiKey: process.env.SARVAM_API_KEY ?? "",
  sarvamBaseUrl: process.env.SARVAM_BASE_URL ?? "",
  sarvamLlmModel:
    process.env.SARVAM_LLM_MODEL ?? "sarvam-105b-conversations",
  sarvamSttModel: process.env.SARVAM_STT_MODEL ?? "saaras:v4",
  sarvamTtsModel: process.env.SARVAM_TTS_MODEL ?? "bulbul:v4-flash",
  sarvamTtsSpeaker:
    process.env.SARVAM_TTS_SPEAKER ?? "simran_en_customer",
  sarvamLanguageCode: process.env.SARVAM_LANGUAGE_CODE ?? "en-IN",
  llmProvider: (process.env.LLM_PROVIDER ?? "auto").toLowerCase(),
  // openai/gpt-oss-20b: fast Groq default with reliable OpenAI tool calls.
  // Avoid qwen defaults — they often emit <tool_call> XML and Groq returns tool_use_failed.
  llmModel: process.env.LLM_MODEL ?? "openai/gpt-oss-20b",
  /** OpenAI-compatible base, e.g. http://127.0.0.1:11434/v1 or https://openrouter.ai/api/v1 */
  llmBaseUrl: process.env.LLM_BASE_URL ?? "",
  /** Preferred key for openai_compatible / openai; falls back to OPENAI_API_KEY */
  llmApiKey: process.env.LLM_API_KEY ?? "",
  /** auto | deepgram | openai | assemblyai | whisper_http | browser_lite | stub */
  sttProvider: (process.env.STT_PROVIDER ?? "auto").toLowerCase(),
  /** auto | cartesia | openai | elevenlabs | piper_http | browser_lite | stub */
  ttsProvider: (process.env.TTS_PROVIDER ?? "auto").toLowerCase(),
  deepgramApiKey: process.env.DEEPGRAM_API_KEY ?? "",
  cartesiaApiKey: process.env.CARTESIA_API_KEY ?? "",
  cartesiaVoiceId: process.env.CARTESIA_VOICE_ID ?? "",
  cartesiaModel: process.env.CARTESIA_MODEL ?? "sonic-latest",
  openaiTtsModel: process.env.OPENAI_TTS_MODEL ?? "tts-1",
  openaiTtsVoice: process.env.OPENAI_TTS_VOICE ?? "alloy",
  /** Optional override for OpenAI audio APIs (defaults to api.openai.com/v1) */
  openaiBaseUrl: process.env.OPENAI_BASE_URL ?? "",
  assemblyAiApiKey: process.env.ASSEMBLYAI_API_KEY ?? "",
  elevenLabsApiKey: process.env.ELEVENLABS_API_KEY ?? "",
  elevenLabsVoiceId: process.env.ELEVENLABS_VOICE_ID ?? "21m00Tcm4TlvDq8ikWAM",
  elevenLabsModelId: process.env.ELEVENLABS_MODEL_ID ?? "eleven_turbo_v2_5",
  whisperUrl: process.env.WHISPER_URL ?? "",
  piperUrl: process.env.PIPER_URL ?? "",
  /** Google Identity Services client ID (GIS). Empty disables sign-in. */
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  /** HMAC secret for session cookies. */
  sessionSecret: process.env.SESSION_SECRET ?? "",
  /** AES key material for per-user wallet secrets at rest. */
  walletMasterKey: process.env.WALLET_MASTER_KEY ?? "",
};

export function openRouterKey(): string {
  return env.llmApiKey || env.openaiApiKey;
}

export function geminiKey(): string {
  return env.geminiApiKey || env.llmApiKey;
}

export function openaiVoiceKey(): string {
  return env.llmApiKey || env.openaiApiKey;
}

export function voiceProvidersConfigured(): {
  hosted: boolean;
  fallback: boolean;
  byokVoice: boolean;
} {
  return {
    hosted: Boolean(env.deepgramApiKey && env.cartesiaApiKey),
    fallback: Boolean(env.whisperUrl && env.piperUrl),
    byokVoice: Boolean(
      openaiVoiceKey() ||
        env.sarvamApiKey ||
        env.assemblyAiApiKey ||
        env.elevenLabsApiKey,
    ),
  };
}

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { SettingsUpdate, SettingsView } from "@codecall/shared";
import { env } from "./config.js";

type StoredSettings = Record<string, string | number>;

const ENV_KEY_MAP: Record<string, keyof typeof env> = {
  githubToken: "githubToken",
  groqApiKey: "groqApiKey",
  openaiApiKey: "openaiApiKey",
  anthropicApiKey: "anthropicApiKey",
  geminiApiKey: "geminiApiKey",
  llmApiKey: "llmApiKey",
  deepgramApiKey: "deepgramApiKey",
  cartesiaApiKey: "cartesiaApiKey",
  sarvamApiKey: "sarvamApiKey",
  assemblyAiApiKey: "assemblyAiApiKey",
  elevenLabsApiKey: "elevenLabsApiKey",
  llmProvider: "llmProvider",
  llmModel: "llmModel",
  llmBaseUrl: "llmBaseUrl",
  sttProvider: "sttProvider",
  ttsProvider: "ttsProvider",
  cartesiaVoiceId: "cartesiaVoiceId",
  cartesiaModel: "cartesiaModel",
  openaiBaseUrl: "openaiBaseUrl",
  openaiTtsModel: "openaiTtsModel",
  openaiTtsVoice: "openaiTtsVoice",
  sarvamBaseUrl: "sarvamBaseUrl",
  sarvamLlmModel: "sarvamLlmModel",
  sarvamSttModel: "sarvamSttModel",
  sarvamTtsModel: "sarvamTtsModel",
  sarvamTtsSpeaker: "sarvamTtsSpeaker",
  sarvamLanguageCode: "sarvamLanguageCode",
  elevenLabsVoiceId: "elevenLabsVoiceId",
  elevenLabsModelId: "elevenLabsModelId",
  whisperUrl: "whisperUrl",
  piperUrl: "piperUrl",
  voiceDailyBudgetUsd: "voiceDailyBudgetUsd",
  llmDailyBudgetUsd: "llmDailyBudgetUsd",
  maxConcurrentVoiceSessions: "maxConcurrentVoiceSessions",
  maxCallDurationSec: "maxCallDurationSec",
};

const SECRET_KEYS = new Set([
  "githubToken",
  "groqApiKey",
  "openaiApiKey",
  "anthropicApiKey",
  "geminiApiKey",
  "llmApiKey",
  "deepgramApiKey",
  "cartesiaApiKey",
  "sarvamApiKey",
  "assemblyAiApiKey",
  "elevenLabsApiKey",
]);

const PROCESS_ENV_NAME: Record<string, string> = {
  githubToken: "GITHUB_TOKEN",
  groqApiKey: "GROQ_API_KEY",
  openaiApiKey: "OPENAI_API_KEY",
  anthropicApiKey: "ANTHROPIC_API_KEY",
  geminiApiKey: "GEMINI_API_KEY",
  llmApiKey: "LLM_API_KEY",
  deepgramApiKey: "DEEPGRAM_API_KEY",
  cartesiaApiKey: "CARTESIA_API_KEY",
  sarvamApiKey: "SARVAM_API_KEY",
  assemblyAiApiKey: "ASSEMBLYAI_API_KEY",
  elevenLabsApiKey: "ELEVENLABS_API_KEY",
};

function settingsPath(): string {
  return join(resolve(process.cwd(), env.dataDir), "settings.json");
}

function maskSecret(value: string): { set: boolean; hint?: string } {
  if (!value) return { set: false };
  const hint = value.length <= 4 ? "••••" : `…${value.slice(-4)}`;
  return { set: true, hint };
}

function applyToEnv(stored: StoredSettings): void {
  for (const [key, envKey] of Object.entries(ENV_KEY_MAP)) {
    if (!(key in stored)) continue;
    const raw = stored[key];
    if (typeof env[envKey] === "number") {
      const n = typeof raw === "number" ? raw : Number(raw);
      if (Number.isFinite(n)) {
        (env as Record<string, string | number>)[envKey] = n;
      }
      continue;
    }
    const str = raw == null ? "" : String(raw);
    if (
      envKey === "llmProvider" ||
      envKey === "sttProvider" ||
      envKey === "ttsProvider"
    ) {
      (env as Record<string, string | number>)[envKey] = str.toLowerCase();
    } else {
      (env as Record<string, string | number>)[envKey] = str;
    }
  }
}

async function readStored(): Promise<StoredSettings> {
  try {
    const raw = await readFile(settingsPath(), "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as StoredSettings;
  } catch {
    return {};
  }
}

/** Never write plaintext API keys — hashes only (anti-theft). */
function scrubSecretsForDisk(stored: StoredSettings): {
  stored: StoredSettings;
  migratedPlaintext: Record<string, string>;
} {
  const next: StoredSettings = { ...stored };
  const migratedPlaintext: Record<string, string> = {};
  for (const key of SECRET_KEYS) {
    const raw = next[key];
    if (typeof raw === "string" && raw.length > 0) {
      migratedPlaintext[key] = raw;
      next[`${key}Sha256`] = createHash("sha256").update(raw).digest("hex");
    }
    delete next[key];
  }
  return { stored: next, migratedPlaintext };
}

async function writeStored(stored: StoredSettings): Promise<void> {
  const dir = resolve(process.cwd(), env.dataDir);
  await mkdir(dir, { recursive: true });
  const { stored: safe } = scrubSecretsForDisk(stored);
  await writeFile(settingsPath(), JSON.stringify(safe, null, 2), "utf8");
}

/** Load overlay from DATA_DIR/settings.json onto live `env` (after dotenv). */
export async function loadSettingsOverlay(): Promise<void> {
  const stored = await readStored();
  if (!Object.keys(stored).length) return;
  const { stored: safe, migratedPlaintext } = scrubSecretsForDisk(stored);
  // One-shot: apply any legacy plaintext secrets into process memory, then
  // rewrite disk without them so keys are not left stealable on the host.
  for (const [key, plain] of Object.entries(migratedPlaintext)) {
    const envKey = ENV_KEY_MAP[key];
    if (envKey) {
      (env as Record<string, string | number>)[envKey] = plain;
    }
  }
  applyToEnv(safe);
  if (Object.keys(migratedPlaintext).length) {
    await writeStored(safe);
  }
}

export function settingsWriteProtected(): boolean {
  return Boolean(env.adminToken) || env.nodeEnv === "production";
}

export function getSettingsView(): SettingsView {
  return {
    writeProtected: settingsWriteProtected(),
    secrets: {
      githubToken: maskSecret(env.githubToken),
      groqApiKey: maskSecret(env.groqApiKey),
      openaiApiKey: maskSecret(env.openaiApiKey),
      anthropicApiKey: maskSecret(env.anthropicApiKey),
      geminiApiKey: maskSecret(env.geminiApiKey),
      llmApiKey: maskSecret(env.llmApiKey),
      deepgramApiKey: maskSecret(env.deepgramApiKey),
      cartesiaApiKey: maskSecret(env.cartesiaApiKey),
      sarvamApiKey: maskSecret(env.sarvamApiKey),
      assemblyAiApiKey: maskSecret(env.assemblyAiApiKey),
      elevenLabsApiKey: maskSecret(env.elevenLabsApiKey),
    },
    values: {
      llmProvider: env.llmProvider,
      llmModel: env.llmModel,
      llmBaseUrl: env.llmBaseUrl,
      sttProvider: env.sttProvider,
      ttsProvider: env.ttsProvider,
      cartesiaVoiceId: env.cartesiaVoiceId,
      cartesiaModel: env.cartesiaModel,
      openaiBaseUrl: env.openaiBaseUrl,
      openaiTtsModel: env.openaiTtsModel,
      openaiTtsVoice: env.openaiTtsVoice,
      sarvamBaseUrl: env.sarvamBaseUrl,
      sarvamLlmModel: env.sarvamLlmModel,
      sarvamSttModel: env.sarvamSttModel,
      sarvamTtsModel: env.sarvamTtsModel,
      sarvamTtsSpeaker: env.sarvamTtsSpeaker,
      sarvamLanguageCode: env.sarvamLanguageCode,
      elevenLabsVoiceId: env.elevenLabsVoiceId,
      elevenLabsModelId: env.elevenLabsModelId,
      whisperUrl: env.whisperUrl,
      piperUrl: env.piperUrl,
      voiceDailyBudgetUsd: env.voiceDailyBudgetUsd,
      llmDailyBudgetUsd: env.llmDailyBudgetUsd,
      maxConcurrentVoiceSessions: env.maxConcurrentVoiceSessions,
      maxCallDurationSec: env.maxCallDurationSec,
    },
  };
}

export async function updateSettings(
  patch: SettingsUpdate,
): Promise<SettingsView> {
  const stored = await readStored();

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (!(key in ENV_KEY_MAP)) continue;

    if (SECRET_KEYS.has(key)) {
      const envKey = ENV_KEY_MAP[key]!;
      const processName = PROCESS_ENV_NAME[key];
      const hashKey = `${key}Sha256`;
      // Never persist plaintext API keys on disk (anti-theft). Operator
      // secrets belong in process env; visitor BYOK uses session vault only.
      delete stored[key];
      if (value === "") {
        delete stored[hashKey];
        (env as Record<string, string | number>)[envKey] =
          (processName ? process.env[processName] : "") ?? "";
      } else if (typeof value === "string") {
        stored[hashKey] = createHash("sha256").update(value).digest("hex");
        (env as Record<string, string | number>)[envKey] = value;
      }
      continue;
    }

    if (typeof value === "number") {
      stored[key] = value;
    } else if (typeof value === "string") {
      stored[key] = value;
    }
  }

  applyToEnv(stored);
  await writeStored(stored);
  return getSettingsView();
}

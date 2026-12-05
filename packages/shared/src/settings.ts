import { z } from "zod";

/** Secret fields — GET returns set/hint only; PUT accepts plain string or "" to clear. */
export const SECRET_SETTING_KEYS = [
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
] as const;

export type SecretSettingKey = (typeof SECRET_SETTING_KEYS)[number];

export const PUBLIC_SETTING_KEYS = [
  "llmProvider",
  "llmModel",
  "llmBaseUrl",
  "sttProvider",
  "ttsProvider",
  "cartesiaVoiceId",
  "cartesiaModel",
  "openaiBaseUrl",
  "openaiTtsModel",
  "openaiTtsVoice",
  "sarvamBaseUrl",
  "sarvamLlmModel",
  "sarvamSttModel",
  "sarvamTtsModel",
  "sarvamTtsSpeaker",
  "sarvamLanguageCode",
  "elevenLabsVoiceId",
  "elevenLabsModelId",
  "whisperUrl",
  "piperUrl",
  "voiceDailyBudgetUsd",
  "llmDailyBudgetUsd",
  "maxConcurrentVoiceSessions",
  "maxCallDurationSec",
] as const;

export type PublicSettingKey = (typeof PUBLIC_SETTING_KEYS)[number];

export const SecretFieldViewSchema = z.object({
  set: z.boolean(),
  hint: z.string().optional(),
});

export const SettingsViewSchema = z.object({
  /** When true, PUT /api/settings needs Authorization: Bearer <ADMIN_TOKEN>. */
  writeProtected: z.boolean(),
  secrets: z.object({
    githubToken: SecretFieldViewSchema,
    groqApiKey: SecretFieldViewSchema,
    openaiApiKey: SecretFieldViewSchema,
    anthropicApiKey: SecretFieldViewSchema,
    geminiApiKey: SecretFieldViewSchema,
    llmApiKey: SecretFieldViewSchema,
    deepgramApiKey: SecretFieldViewSchema,
    cartesiaApiKey: SecretFieldViewSchema,
    sarvamApiKey: SecretFieldViewSchema,
    assemblyAiApiKey: SecretFieldViewSchema,
    elevenLabsApiKey: SecretFieldViewSchema,
  }),
  values: z.object({
    llmProvider: z.string(),
    llmModel: z.string(),
    llmBaseUrl: z.string(),
    sttProvider: z.string(),
    ttsProvider: z.string(),
    cartesiaVoiceId: z.string(),
    cartesiaModel: z.string(),
    openaiBaseUrl: z.string(),
    openaiTtsModel: z.string(),
    openaiTtsVoice: z.string(),
    sarvamBaseUrl: z.string(),
    sarvamLlmModel: z.string(),
    sarvamSttModel: z.string(),
    sarvamTtsModel: z.string(),
    sarvamTtsSpeaker: z.string(),
    sarvamLanguageCode: z.string(),
    elevenLabsVoiceId: z.string(),
    elevenLabsModelId: z.string(),
    whisperUrl: z.string(),
    piperUrl: z.string(),
    voiceDailyBudgetUsd: z.number(),
    llmDailyBudgetUsd: z.number(),
    maxConcurrentVoiceSessions: z.number(),
    maxCallDurationSec: z.number(),
  }),
});
export type SettingsView = z.infer<typeof SettingsViewSchema>;

const optionalString = z.string().optional();
const optionalNumber = z.number().finite().optional();

/** PUT body — omit a secret to keep; "" clears; non-empty replaces. */
export const SettingsUpdateSchema = z.object({
  githubToken: optionalString,
  groqApiKey: optionalString,
  openaiApiKey: optionalString,
  anthropicApiKey: optionalString,
  geminiApiKey: optionalString,
  llmApiKey: optionalString,
  deepgramApiKey: optionalString,
  cartesiaApiKey: optionalString,
  sarvamApiKey: optionalString,
  assemblyAiApiKey: optionalString,
  elevenLabsApiKey: optionalString,
  llmProvider: optionalString,
  llmModel: optionalString,
  llmBaseUrl: optionalString,
  sttProvider: optionalString,
  ttsProvider: optionalString,
  cartesiaVoiceId: optionalString,
  cartesiaModel: optionalString,
  openaiBaseUrl: optionalString,
  openaiTtsModel: optionalString,
  openaiTtsVoice: optionalString,
  sarvamBaseUrl: optionalString,
  sarvamLlmModel: optionalString,
  sarvamSttModel: optionalString,
  sarvamTtsModel: optionalString,
  sarvamTtsSpeaker: optionalString,
  sarvamLanguageCode: optionalString,
  elevenLabsVoiceId: optionalString,
  elevenLabsModelId: optionalString,
  whisperUrl: optionalString,
  piperUrl: optionalString,
  voiceDailyBudgetUsd: optionalNumber,
  llmDailyBudgetUsd: optionalNumber,
  maxConcurrentVoiceSessions: optionalNumber,
  maxCallDurationSec: optionalNumber,
});
export type SettingsUpdate = z.infer<typeof SettingsUpdateSchema>;

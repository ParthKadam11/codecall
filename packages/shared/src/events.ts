import { z } from "zod";
import { SecretFieldViewSchema } from "./settings.js";

/** Call / agent visible state for the UI chip */
export const CallStateSchema = z.enum([
  "idle",
  "listening",
  "endpointed",
  "thinking",
  "tool_pending",
  "speaking",
  "queued",
  "error",
]);
export type CallState = z.infer<typeof CallStateSchema>;

export const VoicePathSchema = z.enum([
  "hosted",
  "byok",
  "local",
  "fallback",
  "stub",
]);

export const ProviderOptionSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["stt", "tts", "llm"]),
  label: z.string().min(1),
  available: z.boolean(),
  pathHint: VoicePathSchema.optional(),
});
export type ProviderOptionEvent = z.infer<typeof ProviderOptionSchema>;

export const CiteSchema = z.object({
  path: z.string().min(1),
  startLine: z.number().int().positive(),
  endLine: z.number().int().positive(),
});
export type Cite = z.infer<typeof CiteSchema>;

export const TurnTimingSchema = z.object({
  turnId: z.string(),
  tEndpointMs: z.number().optional(),
  tSttFinalMs: z.number().optional(),
  tLlmFirstMs: z.number().optional(),
  tTtsFirstMs: z.number().optional(),
  tToolMs: z.number().optional(),
  estimatedCostUsd: z.number().optional(),
  path: z
    .enum(["hosted", "byok", "local", "fallback", "text"])
    .optional(),
});
export type TurnTiming = z.infer<typeof TurnTimingSchema>;

/** Server → client events over the session WebSocket */
export const ServerEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("state"),
    state: CallStateSchema,
    detail: z.string().optional(),
  }),
  z.object({
    type: z.literal("providers"),
    path: VoicePathSchema,
    stt: z.string(),
    tts: z.string(),
    llm: z.string(),
    llmModel: z.string().optional(),
    available: z.array(ProviderOptionSchema),
  }),
  z.object({
    type: z.literal("transcript"),
    role: z.enum(["user", "assistant", "system"]),
    text: z.string(),
    final: z.boolean().default(true),
  }),
  z.object({
    type: z.literal("partial_transcript"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("tool_start"),
    name: z.string(),
    args: z.record(z.unknown()).optional(),
  }),
  z.object({
    type: z.literal("tool_end"),
    name: z.string(),
    ok: z.boolean(),
    summary: z.string().optional(),
  }),
  z.object({
    type: z.literal("cite"),
    cite: CiteSchema,
  }),
  z.object({
    type: z.literal("speak"),
    text: z.string(),
    turnId: z.string().optional(),
  }),
  z.object({
    type: z.literal("audio"),
    /** base64 PCM/s16le or vendor chunk; format negotiated at session start */
    chunkBase64: z.string(),
    mime: z.string().default("audio/pcm"),
  }),
  z.object({
    type: z.literal("index_progress"),
    phase: z.enum([
      "resolving",
      "downloading",
      "unpacking",
      "indexing",
      "summarizing",
      "ready",
      "error",
    ]),
    message: z.string().optional(),
    percent: z.number().min(0).max(100).optional(),
  }),
  z.object({
    type: z.literal("queue"),
    position: z.number().int().nonnegative(),
    etaSec: z.number().optional(),
  }),
  z.object({
    type: z.literal("timing"),
    timing: TurnTimingSchema,
  }),
  z.object({
    type: z.literal("error"),
    code: z.string(),
    message: z.string(),
    recoverable: z.boolean().default(true),
  }),
  z.object({
    type: z.literal("credentials"),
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
    }),
    ready: z.object({
      llm: z.boolean(),
      voice: z.boolean(),
    }),
    sessionScoped: z.boolean(),
  }),
]);
export type ServerEvent = z.infer<typeof ServerEventSchema>;

const optionalCredString = z.string().max(8_192).optional();

/** Client → server events */
export const ClientEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("start_call"),
    repoId: z.string().min(1),
    mode: z.enum(["voice", "text"]).default("voice"),
  }),
  z.object({
    type: z.literal("end_call"),
  }),
  z.object({
    type: z.literal("barge_in"),
  }),
  z.object({
    type: z.literal("mute"),
    muted: z.boolean(),
  }),
  z.object({
    type: z.literal("text_message"),
    text: z.string().min(1).max(4000),
    repoId: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal("audio"),
    chunkBase64: z.string(),
    mime: z.string().default("audio/pcm"),
  }),
  z.object({
    type: z.literal("set_providers"),
    /** Must be an available provider id from the last `providers` event /health catalog. */
    stt: z.string().min(1).optional(),
    tts: z.string().min(1).optional(),
    llm: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal("auth"),
    /** Session token from Google sign-in (loads encrypted key wallet into vault). */
    token: z.string().min(1),
  }),
  z.object({
    type: z.literal("set_credentials"),
    /** Wipe the session vault before applying this patch. */
    clear: z.boolean().optional(),
    secrets: z
      .object({
        githubToken: optionalCredString,
        groqApiKey: optionalCredString,
        openaiApiKey: optionalCredString,
        anthropicApiKey: optionalCredString,
        geminiApiKey: optionalCredString,
        llmApiKey: optionalCredString,
        deepgramApiKey: optionalCredString,
        cartesiaApiKey: optionalCredString,
        sarvamApiKey: optionalCredString,
        assemblyAiApiKey: optionalCredString,
        elevenLabsApiKey: optionalCredString,
      })
      .optional(),
    values: z
      .object({
        llmProvider: optionalCredString,
        llmModel: optionalCredString,
        llmBaseUrl: optionalCredString,
        sttProvider: optionalCredString,
        ttsProvider: optionalCredString,
        cartesiaVoiceId: optionalCredString,
        cartesiaModel: optionalCredString,
        openaiBaseUrl: optionalCredString,
        openaiTtsModel: optionalCredString,
        openaiTtsVoice: optionalCredString,
        sarvamBaseUrl: optionalCredString,
        sarvamLlmModel: optionalCredString,
        sarvamSttModel: optionalCredString,
        sarvamTtsModel: optionalCredString,
        sarvamTtsSpeaker: optionalCredString,
        sarvamLanguageCode: optionalCredString,
        elevenLabsVoiceId: optionalCredString,
        elevenLabsModelId: optionalCredString,
        whisperUrl: optionalCredString,
        piperUrl: optionalCredString,
      })
      .optional(),
  }),
]);
export type ClientEvent = z.infer<typeof ClientEventSchema>;

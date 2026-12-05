import type { FastifyInstance } from "fastify";
import { budget } from "../budget.js";
import { env } from "../config.js";
import { latencySnapshot } from "../metrics.js";
import { providersSnapshot } from "../providers/router.js";

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  const payload = () => {
    const snap = providersSnapshot();
    return {
      ok: true,
      service: "codecall-server",
      ready: true,
      version: "0.1.0",
      providers: {
        path: snap.selection.path,
        stt: snap.selection.stt,
        tts: snap.selection.tts,
        llm: snap.selection.llm,
        llmProvider: env.llmProvider,
        llmModel: snap.selection.llmModel,
        llmBaseUrlConfigured: Boolean(env.llmBaseUrl),
        sttProviderEnv: snap.envDefaults.stt,
        ttsProviderEnv: snap.envDefaults.tts,
        hostedConfigured: snap.caps.hosted,
        fallbackConfigured: snap.caps.fallback,
        byokVoiceConfigured: snap.caps.byokVoice,
        groqConfigured: Boolean(env.groqApiKey),
        openaiCompatibleConfigured: Boolean(env.llmBaseUrl),
        openaiConfigured: Boolean(env.openaiApiKey || env.llmApiKey),
        openrouterConfigured: Boolean(env.llmApiKey || env.openaiApiKey),
        anthropicConfigured: Boolean(env.anthropicApiKey),
        geminiConfigured: Boolean(env.geminiApiKey || env.llmApiKey),
        sarvamConfigured: Boolean(env.sarvamApiKey),
        deepgramConfigured: Boolean(env.deepgramApiKey),
        assemblyaiConfigured: Boolean(env.assemblyAiApiKey),
        cartesiaConfigured: Boolean(env.cartesiaApiKey),
        elevenlabsConfigured: Boolean(env.elevenLabsApiKey),
        whisperConfigured: Boolean(env.whisperUrl),
        piperConfigured: Boolean(env.piperUrl),
        available: snap.available,
        selection: snap.selection,
        envDefaults: snap.envDefaults,
      },
      budget: budget.snapshot(),
      latency: latencySnapshot(),
    };
  };

  app.get("/health", async () => payload());
  app.get("/api/providers", async () => {
    const snap = providersSnapshot();
    return {
      selection: snap.selection,
      available: snap.available,
      envDefaults: snap.envDefaults,
    };
  });
  app.get("/api/metrics/latency", async () => latencySnapshot());
}

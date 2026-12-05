import type { FastifyInstance } from "fastify";
import { budget } from "../budget.js";
import { env, voiceProvidersConfigured } from "../config.js";
import { latencySnapshot } from "../metrics.js";
import { resolveLlm, resolveProviders, resolveStt } from "../providers/router.js";

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get("/health", async () => {
    const providers = resolveProviders();
    const llm = resolveLlm();
    const stt = resolveStt();
    const caps = voiceProvidersConfigured();
    return {
      ok: true,
      service: "codecall-server",
      providers: {
        path: providers.path,
        stt: stt.name,
        tts: providers.tts.name,
        llm: llm.name,
        llmProvider: env.llmProvider,
        llmModel: env.llmModel,
        llmBaseUrlConfigured: Boolean(env.llmBaseUrl),
        hostedConfigured: caps.hosted,
        fallbackConfigured: caps.fallback,
        groqConfigured: Boolean(env.groqApiKey),
        openaiCompatibleConfigured: Boolean(
          env.llmBaseUrl &&
            (env.llmApiKey || env.openaiApiKey || env.llmProvider === "openai_compatible"),
        ),
        deepgramConfigured: Boolean(env.deepgramApiKey),
        cartesiaConfigured: Boolean(env.cartesiaApiKey),
        whisperConfigured: Boolean(env.whisperUrl),
        piperConfigured: Boolean(env.piperUrl),
      },
      budget: budget.snapshot(),
      latency: latencySnapshot(),
    };
  });

  app.get("/api/metrics/latency", async () => latencySnapshot());
}

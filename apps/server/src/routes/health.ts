import type { FastifyInstance } from "fastify";
import { budget } from "../budget.js";
import { voiceProvidersConfigured } from "../config.js";
import { resolveProviders } from "../providers/router.js";

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get("/health", async () => {
    const providers = resolveProviders();
    const caps = voiceProvidersConfigured();
    return {
      ok: true,
      service: "codecall-server",
      providers: {
        path: providers.path,
        stt: providers.stt.name,
        tts: providers.tts.name,
        llm: providers.llm.name,
        hostedConfigured: caps.hosted,
        fallbackConfigured: caps.fallback,
      },
      budget: budget.snapshot(),
    };
  });
}

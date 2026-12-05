import { SettingsUpdateSchema } from "@codecall/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { env } from "../config.js";
import { settingsWriteRateLimit } from "../rateLimit.js";
import {
  getSettingsView,
  settingsWriteProtected,
  updateSettings,
} from "../settings.js";

function clientKey(req: FastifyRequest): string {
  const xf = req.headers["x-forwarded-for"];
  if (typeof xf === "string" && xf.trim()) {
    return xf.split(",")[0]?.trim() || req.ip;
  }
  return req.ip;
}

function bearerAuthorized(req: FastifyRequest): boolean {
  const expected = env.adminToken;
  if (!expected) {
    // Production without ADMIN_TOKEN: deny writes (misconfiguration).
    return env.nodeEnv !== "production";
  }
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return false;
  const got = header.slice("Bearer ".length).trim();
  return got.length > 0 && got === expected;
}

export async function settingsRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/settings", async () => getSettingsView());

  app.put("/api/settings", async (req, reply) => {
    if (settingsWriteProtected() && !bearerAuthorized(req)) {
      return reply.code(401).send({
        error: "unauthorized",
        message:
          env.adminToken || env.nodeEnv !== "production"
            ? "Admin token required. Set Authorization: Bearer <ADMIN_TOKEN>."
            : "ADMIN_TOKEN must be set in production before saving settings.",
      });
    }

    const rl = settingsWriteRateLimit(clientKey(req));
    if (!rl.ok) {
      reply.header("retry-after", String(rl.retryAfterSec));
      return reply.code(429).send({
        error: "rate_limited",
        message: `Too many settings writes. Retry in ${rl.retryAfterSec}s.`,
      });
    }

    const parsed = SettingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "invalid_settings",
        message: parsed.error.issues[0]?.message ?? "Invalid settings payload",
      });
    }
    const view = await updateSettings(parsed.data);
    return view;
  });
}

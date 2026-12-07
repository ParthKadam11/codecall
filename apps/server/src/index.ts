import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import Fastify from "fastify";
import { env } from "./config.js";
import { usersDb } from "./db/users.js";
import { hydrateRepoCacheFromDisk } from "./repo/cache.js";
import { authRoutes } from "./routes/auth.js";
import { healthRoutes } from "./routes/health.js";
import { repoRoutes } from "./routes/repos.js";
import { sessionRoutes } from "./routes/session.js";
import { settingsRoutes } from "./routes/settings.js";
import { walletRoutes } from "./routes/wallet.js";
import { loadSettingsOverlay } from "./settings.js";

async function main() {
  const app = Fastify({
    logger: { level: env.logLevel },
    // Caddy sets X-Forwarded-For / X-Real-IP — honor them so rate limits
    // are per visitor, not one shared Docker proxy IP.
    trustProxy: true,
  });

  await loadSettingsOverlay();
  usersDb(); // ensure users.sqlite + wallet tables exist
  const warmed = await hydrateRepoCacheFromDisk();
  if (warmed > 0) {
    app.log.info(`Warmed ${warmed} repo cache entr${warmed === 1 ? "y" : "ies"} from disk`);
  }

  const corsOrigin = env.corsOrigin.trim();
  await app.register(cors, {
    origin: corsOrigin
      ? corsOrigin === "*"
        ? true
        : corsOrigin.split(",").map((s) => s.trim()).filter(Boolean)
      : true,
    credentials: true,
  });
  await app.register(cookie);
  await app.register(websocket);
  await app.register(healthRoutes);
  await app.register(repoRoutes);
  await app.register(settingsRoutes);
  await app.register(authRoutes);
  await app.register(walletRoutes);
  await app.register(sessionRoutes);

  if (env.nodeEnv === "production" && !env.adminToken) {
    app.log.warn(
      "ADMIN_TOKEN is unset in production — PUT /api/settings is locked until you set one",
    );
  }

  await app.listen({ port: env.port, host: env.host });
  app.log.info(`CodeCall server on http://${env.host}:${env.port}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

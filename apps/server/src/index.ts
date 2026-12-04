import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import Fastify from "fastify";
import { env } from "./config.js";
import { healthRoutes } from "./routes/health.js";
import { repoRoutes } from "./routes/repos.js";
import { sessionRoutes } from "./routes/session.js";

async function main() {
  const app = Fastify({
    logger: { level: env.logLevel },
  });

  await app.register(cors, { origin: true });
  await app.register(websocket);
  await app.register(healthRoutes);
  await app.register(repoRoutes);
  await app.register(sessionRoutes);

  await app.listen({ port: env.port, host: env.host });
  app.log.info(`CodeCall server on http://${env.host}:${env.port}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

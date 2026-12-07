import { SettingsUpdateSchema } from "@codecall/shared";
import type { FastifyInstance } from "fastify";
import { sessionFromRequest } from "../auth/session.js";
import { getUserById, updateWallet, walletView } from "../wallet/store.js";

export async function walletRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/wallet", async (req, reply) => {
    const session = sessionFromRequest(req);
    if (!session) {
      return reply.code(401).send({
        error: "unauthorized",
        message: "Sign in with Google to open your key wallet.",
      });
    }
    const user = getUserById(session.uid);
    if (!user) {
      return reply.code(401).send({
        error: "unauthorized",
        message: "Session expired. Sign in again.",
      });
    }
    return { user, ...walletView(user.id) };
  });

  app.put("/api/wallet", async (req, reply) => {
    const session = sessionFromRequest(req);
    if (!session) {
      return reply.code(401).send({
        error: "unauthorized",
        message: "Sign in with Google to save keys to your wallet.",
      });
    }
    const parsed = SettingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "invalid_wallet",
        message: parsed.error.issues[0]?.message ?? "Invalid wallet payload",
      });
    }
    updateWallet(session.uid, parsed.data);
    return { user: getUserById(session.uid), ...walletView(session.uid) };
  });
}

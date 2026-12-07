import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { googleAuthConfigured, verifyGoogleIdToken } from "../auth/google.js";
import {
  clearSessionCookie,
  sessionFromRequest,
  setSessionCookie,
  signSession,
} from "../auth/session.js";
import { env } from "../config.js";
import { upsertGoogleUser } from "../wallet/store.js";

const GoogleLoginSchema = z.object({
  credential: z.string().min(20),
});

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/auth/config", async () => ({
    googleEnabled: googleAuthConfigured(),
    googleClientId: env.googleClientId || null,
  }));

  app.get("/api/auth/me", async (req) => {
    const session = sessionFromRequest(req);
    if (!session) return { user: null };
    return {
      user: {
        id: session.uid,
        email: session.email,
        name: session.name,
        picture: session.picture,
      },
    };
  });

  app.post("/api/auth/google", async (req, reply) => {
    if (!googleAuthConfigured()) {
      return reply.code(503).send({
        error: "auth_disabled",
        message: "Set GOOGLE_CLIENT_ID to enable Google sign-in.",
      });
    }
    const parsed = GoogleLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "invalid_body",
        message: "Missing Google credential.",
      });
    }
    try {
      const profile = await verifyGoogleIdToken(parsed.data.credential);
      const user = upsertGoogleUser(profile);
      const token = signSession({
        uid: user.id,
        email: user.email,
        name: user.name,
        picture: user.picture,
      });
      setSessionCookie(reply, token);
      return {
        user,
        /** Opaque session token for WS auth when cookies are not sent. */
        sessionToken: token,
      };
    } catch (err) {
      return reply.code(401).send({
        error: "auth_failed",
        message:
          err instanceof Error ? err.message : "Google sign-in failed.",
      });
    }
  });

  app.post("/api/auth/logout", async (_req, reply) => {
    clearSessionCookie(reply);
    return { ok: true };
  });
}

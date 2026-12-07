import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { env } from "../config.js";

export const SESSION_COOKIE = "codecall_session";
const SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30 days

export type SessionClaims = {
  uid: string;
  email: string;
  name: string;
  picture: string;
  exp: number;
};

function signingKey(): string {
  return env.sessionSecret || env.walletMasterKey || env.adminToken || "codecall-dev-session";
}

function b64url(buf: Buffer | string): string {
  const b = typeof buf === "string" ? Buffer.from(buf, "utf8") : buf;
  return b
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromB64url(s: string): Buffer {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}

export function signSession(claims: Omit<SessionClaims, "exp">): string {
  const full: SessionClaims = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
  };
  const payload = b64url(JSON.stringify(full));
  const sig = b64url(
    createHmac("sha256", signingKey()).update(payload).digest(),
  );
  return `${payload}.${sig}`;
}

export function verifySession(token: string | undefined | null): SessionClaims | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = b64url(
    createHmac("sha256", signingKey()).update(payload).digest(),
  );
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const claims = JSON.parse(fromB64url(payload).toString("utf8")) as SessionClaims;
    if (!claims?.uid || !claims.exp) return null;
    if (claims.exp * 1000 < Date.now()) return null;
    return claims;
  } catch {
    return null;
  }
}

export function readSessionToken(req: FastifyRequest): string | null {
  const cookie = (req.cookies as Record<string, string | undefined> | undefined)?.[
    SESSION_COOKIE
  ];
  if (cookie) return cookie;
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) {
    const t = auth.slice("Bearer ".length).trim();
    if (t) return t;
  }
  return null;
}

export function sessionFromRequest(req: FastifyRequest): SessionClaims | null {
  return verifySession(readSessionToken(req));
}

export function setSessionCookie(reply: FastifyReply, token: string): void {
  const secure = env.nodeEnv === "production";
  reply.setCookie(SESSION_COOKIE, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure,
    maxAge: SESSION_TTL_SEC,
  });
}

export function clearSessionCookie(reply: FastifyReply): void {
  reply.clearCookie(SESSION_COOKIE, { path: "/" });
}

export function newUserId(): string {
  return randomUUID();
}

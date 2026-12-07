import type { FastifyRequest } from "fastify";

/**
 * Real client IP behind Caddy/nginx. Without this, every visitor shares the
 * Docker proxy address and burns one global rate-limit bucket.
 */
export function clientIp(req: FastifyRequest): string {
  const xf = req.headers["x-forwarded-for"];
  if (typeof xf === "string" && xf.trim()) {
    return xf.split(",")[0]?.trim() || req.ip || "unknown";
  }
  if (Array.isArray(xf) && xf[0]) {
    return xf[0].split(",")[0]?.trim() || req.ip || "unknown";
  }
  const real = req.headers["x-real-ip"];
  if (typeof real === "string" && real.trim()) return real.trim();
  return req.ip || "unknown";
}

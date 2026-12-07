type Bucket = { count: number; resetAt: number };

/**
 * Tiny in-memory token bucket by key (usually IP). Process-local only.
 */
export function createRateLimiter(opts: {
  windowMs: number;
  max: number;
}): (key: string) => { ok: true } | { ok: false; retryAfterSec: number } {
  const buckets = new Map<string, Bucket>();

  return (key: string) => {
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || now >= b.resetAt) {
      b = { count: 0, resetAt: now + opts.windowMs };
      buckets.set(key, b);
    }
    b.count += 1;
    if (b.count > opts.max) {
      return {
        ok: false,
        retryAfterSec: Math.max(1, Math.ceil((b.resetAt - now) / 1000)),
      };
    }
    return { ok: true };
  };
}

export const indexRateLimit = createRateLimiter({
  windowMs: 60_000,
  max: 30,
});

export const voiceStartRateLimit = createRateLimiter({
  windowMs: 60_000,
  max: 40,
});

export const settingsWriteRateLimit = createRateLimiter({
  windowMs: 60_000,
  max: 60,
});

/** BYOK re-push on connect/start is normal; keep this generous per real IP. */
export const credentialsWriteRateLimit = createRateLimiter({
  windowMs: 60_000,
  max: 120,
});

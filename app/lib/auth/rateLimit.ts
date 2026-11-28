/**
 * Small in-process fixed-window limiter for unauthenticated endpoints.
 * Kept on globalThis so Next.js dev hot reloads don't reset it. A multi-instance
 * deployment should replace this with a shared store (Redis/DB).
 */

type Bucket = { count: number; resetAt: number };

const globalForLimit = globalThis as typeof globalThis & { __tradesureRateLimit?: Map<string, Bucket> };
const buckets = globalForLimit.__tradesureRateLimit ?? (globalForLimit.__tradesureRateLimit = new Map());

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfter: number;
}

export function rateLimit(key: string, limit = 10, windowMs = 5 * 60 * 1000, now = Date.now()): RateLimitResult {
  for (const [id, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(id);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfter: Math.ceil(windowMs / 1000) };
  }
  if (bucket.count >= limit) {
    return { allowed: false, remaining: 0, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  bucket.count += 1;
  return { allowed: true, remaining: limit - bucket.count, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) };
}

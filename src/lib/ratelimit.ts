import { ApiError } from "./http";

// ponytail: in-process memory, one instance only; move to Redis when the API runs on several instances
const hits = new Map<string, number[]>();

/** Allows [limit] calls per [windowMs] for [key], else throws `rate_limited` (429). */
export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) throw new ApiError("rate_limited", 429);
  recent.push(now);
  hits.set(key, recent);
}

export const resetRateLimits = () => hits.clear();

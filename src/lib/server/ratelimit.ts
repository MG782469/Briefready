import "server-only";

/** Per-IP token bucket (best effort per server instance). 12 AI reviews / minute / IP. */
const buckets = new Map<string, { tokens: number; at: number }>();
const CAPACITY = 12;
const REFILL_PER_MS = CAPACITY / 60_000;

export function take(ip: string): boolean {
  const now = Date.now();
  const b = buckets.get(ip) ?? { tokens: CAPACITY, at: now };
  b.tokens = Math.min(CAPACITY, b.tokens + (now - b.at) * REFILL_PER_MS);
  b.at = now;
  if (b.tokens < 1) {
    buckets.set(ip, b);
    return false;
  }
  b.tokens -= 1;
  buckets.set(ip, b);
  if (buckets.size > 5000) buckets.clear();
  return true;
}

/** Only the public sample texts are cached on the server; client text never is. */
const sampleCache = new Map<string, unknown>();
export const cache = {
  get: (k: string) => sampleCache.get(k),
  set: (k: string, v: unknown) => {
    if (sampleCache.size > 50) sampleCache.clear();
    sampleCache.set(k, v);
  },
};

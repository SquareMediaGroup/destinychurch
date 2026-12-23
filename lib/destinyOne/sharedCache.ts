// Shared reads for the Church tab: ChurchSuite (or YouTube) is asked once, not
// once per person. Kept in this server instance's memory.

const FAIL_TTL_MS = 60 * 1000;
const MAX_CACHED = 300;

interface Held {
  until: number;
  value: Promise<unknown>;
}
const cache = new Map<string, Held>();

/** Remembers the promise, so people opening the tab together share one request. Failures are kept for a minute. */
export function shared<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.value as Promise<T>;
  if (cache.size >= MAX_CACHED) {
    for (const [k, h] of cache) if (h.until <= now) cache.delete(k);
    if (cache.size >= MAX_CACHED) cache.clear();
  }
  const value = load();
  const held: Held = { until: now + ttl, value };
  cache.set(key, held);
  value.catch(() => {
    held.until = Math.min(held.until, Date.now() + FAIL_TTL_MS);
  });
  return value;
}

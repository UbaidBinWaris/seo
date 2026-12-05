import "server-only";

type Entry = { expiresAt: number; value: Promise<unknown> };

const store = new Map<string, Entry>();

/**
 * In-process cache for slow read-only API calls (Search Console, GA4).
 * Concurrent callers share one in-flight request; failures are never cached.
 */
export function memo<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expiresAt > now) return hit.value as Promise<T>;

  const value = load();
  store.set(key, { expiresAt: now + ttlMs, value });
  value.catch(() => store.delete(key));
  return value;
}

export function invalidateCache(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

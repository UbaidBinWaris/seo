/**
 * Limits wrong-password attempts per visitor address. After `maxFailures` wrong passwords within
 * `windowMs`, that address is refused until the window ends. The app runs as one Node.js process,
 * so memory is enough; a restart clears it.
 */
export type LoginThrottleOptions = {
  maxFailures?: number;
  windowMs?: number;
  /** Caps memory if many different addresses try at once. */
  maxTracked?: number;
};

type Entry = { failures: number; windowEndsAt: number };

export class LoginThrottle {
  private readonly entries = new Map<string, Entry>();
  private readonly maxFailures: number;
  private readonly windowMs: number;
  private readonly maxTracked: number;

  constructor({ maxFailures = 10, windowMs = 15 * 60 * 1000, maxTracked = 10_000 }: LoginThrottleOptions = {}) {
    this.maxFailures = maxFailures;
    this.windowMs = windowMs;
    this.maxTracked = maxTracked;
  }

  /** Milliseconds until this address may try again; 0 means it may try now. */
  retryAfterMs(address: string, now: number = Date.now()): number {
    const entry = this.entries.get(address);
    if (!entry || entry.windowEndsAt <= now || entry.failures < this.maxFailures) return 0;
    return entry.windowEndsAt - now;
  }

  recordFailure(address: string, now: number = Date.now()): void {
    const entry = this.entries.get(address);
    if (entry && entry.windowEndsAt > now) {
      entry.failures += 1;
      return;
    }
    if (!entry && this.entries.size >= this.maxTracked) this.prune(now);
    this.entries.set(address, { failures: 1, windowEndsAt: now + this.windowMs });
  }

  reset(address: string): void {
    this.entries.delete(address);
  }

  get size(): number {
    return this.entries.size;
  }

  private prune(now: number): void {
    for (const [address, entry] of this.entries) {
      if (entry.windowEndsAt <= now) this.entries.delete(address);
    }
    // Still full: drop the oldest windows first (a Map iterates in insertion order).
    for (const address of this.entries.keys()) {
      if (this.entries.size < this.maxTracked) break;
      this.entries.delete(address);
    }
  }
}

/**
 * The visitor's address as reported by the reverse proxy. Caddy replaces any X-Forwarded-For header
 * the visitor sends, so the first entry is trustworthy behind it. Without a proxy (local development)
 * every request shares one bucket.
 */
export function clientAddress(forwardedFor: string | null): string {
  const first = forwardedFor?.split(",")[0]?.trim();
  return first || "unknown";
}

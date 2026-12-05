import { describe, expect, it } from "vitest";
import { clientAddress, LoginThrottle } from "./login-throttle";

const MINUTE = 60_000;

describe("LoginThrottle", () => {
  it("allows attempts until the limit, then blocks until the window ends", () => {
    const throttle = new LoginThrottle({ maxFailures: 3, windowMs: 15 * MINUTE });
    const start = 1_000_000;

    throttle.recordFailure("1.2.3.4", start);
    throttle.recordFailure("1.2.3.4", start + MINUTE);
    expect(throttle.retryAfterMs("1.2.3.4", start + MINUTE)).toBe(0);

    throttle.recordFailure("1.2.3.4", start + 2 * MINUTE);
    expect(throttle.retryAfterMs("1.2.3.4", start + 2 * MINUTE)).toBe(13 * MINUTE);
    expect(throttle.retryAfterMs("1.2.3.4", start + 15 * MINUTE)).toBe(0);
  });

  it("tracks each address separately", () => {
    const throttle = new LoginThrottle({ maxFailures: 1 });
    throttle.recordFailure("1.1.1.1", 0);
    expect(throttle.retryAfterMs("1.1.1.1", 0)).toBeGreaterThan(0);
    expect(throttle.retryAfterMs("2.2.2.2", 0)).toBe(0);
  });

  it("starts a fresh window after the old one ends", () => {
    const throttle = new LoginThrottle({ maxFailures: 2, windowMs: 10 * MINUTE });
    throttle.recordFailure("ip", 0);
    throttle.recordFailure("ip", 11 * MINUTE);
    expect(throttle.retryAfterMs("ip", 11 * MINUTE)).toBe(0);
  });

  it("clears an address after a successful login", () => {
    const throttle = new LoginThrottle({ maxFailures: 1 });
    throttle.recordFailure("ip", 0);
    throttle.reset("ip");
    expect(throttle.retryAfterMs("ip", 0)).toBe(0);
  });

  it("never tracks more than maxTracked addresses", () => {
    const throttle = new LoginThrottle({ maxTracked: 3, windowMs: 10 * MINUTE });
    for (let i = 0; i < 10; i++) throttle.recordFailure(`ip-${i}`, i);
    expect(throttle.size).toBeLessThanOrEqual(3);
    expect(throttle.retryAfterMs("ip-9", 9)).toBe(0); // newest is still tracked, just under the limit
  });
});

describe("clientAddress", () => {
  it("uses the first X-Forwarded-For entry", () => {
    expect(clientAddress("203.0.113.7, 10.0.0.1")).toBe("203.0.113.7");
    expect(clientAddress("  203.0.113.7  ")).toBe("203.0.113.7");
  });

  it("falls back to one shared bucket without a proxy", () => {
    expect(clientAddress(null)).toBe("unknown");
    expect(clientAddress("")).toBe("unknown");
  });
});

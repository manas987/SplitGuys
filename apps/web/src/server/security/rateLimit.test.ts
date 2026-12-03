import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { rateLimit, resetRateLimits } from "./rateLimit";

const opts = { limit: 3, windowMs: 60_000 };
const T0 = new Date("2026-01-01T00:00:00Z").getTime();

describe("rateLimit", () => {
  beforeEach(() => {
    resetRateLimits();
    setSystemTime(T0);
  });
  afterEach(() => setSystemTime());

  test("allows up to limit, then blocks with retryAfterSec", () => {
    for (let i = 0; i < 3; i++) expect(rateLimit("k", opts)).toEqual({ ok: true, retryAfterSec: 0 });
    expect(rateLimit("k", opts)).toEqual({ ok: false, retryAfterSec: 60 });
  });

  test("retryAfterSec counts down and rounds up", () => {
    for (let i = 0; i < 3; i++) rateLimit("k", opts);
    setSystemTime(T0 + 59_001);
    expect(rateLimit("k", opts)).toEqual({ ok: false, retryAfterSec: 1 });
    setSystemTime(T0 + 30_500);
    expect(rateLimit("k", opts).retryAfterSec).toBe(30);
  });

  test("window rolls over at exactly windowMs", () => {
    for (let i = 0; i < 4; i++) rateLimit("k", opts);
    setSystemTime(T0 + 59_999);
    expect(rateLimit("k", opts).ok).toBe(false);
    setSystemTime(T0 + 60_000);
    expect(rateLimit("k", opts).ok).toBe(true);
    expect(rateLimit("k", opts).ok).toBe(true);
    expect(rateLimit("k", opts).ok).toBe(true);
    expect(rateLimit("k", opts)).toEqual({ ok: false, retryAfterSec: 60 });
  });

  test("blocked attempts do not extend the window", () => {
    for (let i = 0; i < 3; i++) rateLimit("k", opts);
    for (let s = 10; s < 60; s += 10) {
      setSystemTime(T0 + s * 1000);
      expect(rateLimit("k", opts).ok).toBe(false);
    }
    setSystemTime(T0 + 60_000);
    expect(rateLimit("k", opts).ok).toBe(true);
  });

  test("keys are independent", () => {
    for (let i = 0; i < 3; i++) rateLimit("a", opts);
    expect(rateLimit("a", opts).ok).toBe(false);
    expect(rateLimit("b", opts).ok).toBe(true);
  });

  test("resetRateLimits clears every bucket", () => {
    for (let i = 0; i < 4; i++) rateLimit("k", opts);
    resetRateLimits();
    expect(rateLimit("k", opts).ok).toBe(true);
  });
});

import { afterAll, afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import pg from "pg";
import { pool } from "../db/client";
import { resetDb } from "../test/fixtures";
import { rateLimit, release, resetRateLimits } from "./rateLimit";

const count1 = { limit: 1_000, windowMs: 60_000 }; // counts without hitting the cap

const opts = { limit: 3, windowMs: 60_000 };
const T0 = new Date("2026-01-01T00:00:00Z").getTime();
const rows = async () => Number((await pool().query("SELECT count(*) FROM rate_limits")).rows[0].count);

describe("rateLimit (Postgres fixed window)", () => {
  beforeEach(async () => {
    await resetDb();
    await resetRateLimits();
    setSystemTime(T0);
  });
  afterEach(() => setSystemTime());

  test("allows up to limit, then blocks with retryAfterSec", async () => {
    for (let i = 0; i < 3; i++) expect(await rateLimit("k", opts)).toEqual({ ok: true, retryAfterSec: 0 });
    expect(await rateLimit("k", opts)).toEqual({ ok: false, retryAfterSec: 60 });
  });

  test("retryAfterSec counts down and rounds up", async () => {
    for (let i = 0; i < 3; i++) await rateLimit("k", opts);
    setSystemTime(T0 + 59_001);
    expect(await rateLimit("k", opts)).toEqual({ ok: false, retryAfterSec: 1 });
    setSystemTime(T0 + 30_500);
    expect((await rateLimit("k", opts)).retryAfterSec).toBe(30);
  });

  test("window rolls over at exactly windowMs", async () => {
    for (let i = 0; i < 4; i++) await rateLimit("k", opts);
    setSystemTime(T0 + 59_999);
    expect((await rateLimit("k", opts)).ok).toBe(false);
    setSystemTime(T0 + 60_000);
    for (let i = 0; i < 3; i++) expect((await rateLimit("k", opts)).ok).toBe(true);
    expect(await rateLimit("k", opts)).toEqual({ ok: false, retryAfterSec: 60 });
  });

  test("blocked attempts do not extend the window", async () => {
    for (let i = 0; i < 3; i++) await rateLimit("k", opts);
    for (let s = 10; s < 60; s += 10) {
      setSystemTime(T0 + s * 1000);
      expect((await rateLimit("k", opts)).ok).toBe(false);
    }
    setSystemTime(T0 + 60_000);
    expect((await rateLimit("k", opts)).ok).toBe(true);
  });

  test("keys are independent", async () => {
    for (let i = 0; i < 3; i++) await rateLimit("a", opts);
    expect((await rateLimit("a", opts)).ok).toBe(false);
    expect((await rateLimit("b", opts)).ok).toBe(true);
  });

  test("resetRateLimits clears every bucket", async () => {
    for (let i = 0; i < 4; i++) await rateLimit("k", opts);
    await resetRateLimits();
    expect((await rateLimit("k", opts)).ok).toBe(true);
  });

  test("atomic: 20 concurrent hits with limit 5 → exactly 5 allowed", async () => {
    const r = await Promise.all(Array.from({ length: 20 }, () => rateLimit("c", { limit: 5, windowMs: 60_000 })));
    expect(r.filter((x) => x.ok)).toHaveLength(5);
  });

  test("release gives one back (never below 0, never in an expired window)", async () => {
    for (let i = 0; i < 7; i++) await rateLimit("p", count1);
    const count = async () => (await pool().query("SELECT count FROM rate_limits WHERE key = 'p'")).rows[0].count;
    expect(await count()).toBe(7);
    await release("p");
    expect(await count()).toBe(6);
    for (let i = 0; i < 3; i++) await rateLimit("q", opts);
    expect((await rateLimit("q", opts)).ok).toBe(false);
    await release("q");
    await release("q");
    expect((await rateLimit("q", opts)).ok).toBe(true); // 4 capped → 2 → 3
    setSystemTime(T0 + 60_000);
    await release("p");
    expect(await count()).toBe(6);
  });

  test("expired rows are swept at most once a minute", async () => {
    for (let i = 0; i < 5; i++) await rateLimit(`old${i}`, { limit: 1, windowMs: 1_000 });
    expect(await rows()).toBe(5);
    setSystemTime(T0 + 61_000);
    await rateLimit("new", opts); // sweeps the 5 expired rows
    expect(await rows()).toBe(1);
    await rateLimit("short", { limit: 1, windowMs: 1_000 });
    setSystemTime(T0 + 63_000);
    await rateLimit("new2", opts); // within the minute: no sweep yet
    expect(await rows()).toBe(3);
    setSystemTime(T0 + 122_000);
    await rateLimit("new3", opts);
    expect(await rows()).toBe(2); // new and short expired; new2 and new3 live
  });
});

describe("across instances", () => {
  // Two independent pools = two serverless instances sharing one database.
  const a = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  const b = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  beforeEach(async () => {
    await resetDb();
    await resetRateLimits();
  });
  afterAll(async () => {
    await a.end();
    await b.end();
  });

  test("two limiters sharing the DB see the same count", async () => {
    expect((await rateLimit("x", opts, a)).ok).toBe(true);
    expect((await rateLimit("x", opts, b)).ok).toBe(true);
    expect((await rateLimit("x", opts, a)).ok).toBe(true);
    const r = await rateLimit("x", opts, b);
    expect(r.ok).toBe(false);
    expect(r.retryAfterSec).toBeGreaterThan(0);
    await rateLimit("y", count1, a);
    await release("y", b);
    expect((await b.query("SELECT count FROM rate_limits WHERE key = 'y'")).rows[0].count).toBe(0);
  });
});

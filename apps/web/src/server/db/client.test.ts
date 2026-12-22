import { expect, test } from "bun:test";
import { afterCommit, isReadOnly, pool, poolConfig, retryDead, withTx } from "./client";

test("local URL: no ssl; small pool from PG_POOL_MAX; short idle timeout", () => {
  const c = poolConfig("postgres://u:p@localhost:5435/db", 3);
  expect(c).toEqual({ connectionString: "postgres://u:p@localhost:5435/db", max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000, ssl: undefined });
  expect(poolConfig("postgres://u:p@127.0.0.1/db", 5).ssl).toBeUndefined();
});

test("remote host (e.g. Neon) or sslmode=require: ssl on", () => {
  expect(poolConfig("postgres://u:p@ep-x-pooler.us-east-2.aws.neon.tech/db?sslmode=require", 5).ssl).toBe(true);
  expect(poolConfig("postgres://u:p@db.example.com/db", 5).ssl).toBe(true);
  expect(poolConfig("postgres://u:p@localhost/db?sslmode=require", 5).ssl).toBe(true);
});

test("retryDead: a dead pooled connection (frozen serverless instance) is retried once; other errors are not", async () => {
  let n = 0;
  const dead = async () => { if (n++ === 0) throw new Error("Connection terminated unexpectedly"); return "ok"; };
  expect(await retryDead(dead)).toBe("ok");
  expect(n).toBe(2);
  let m = 0;
  const bad = async () => { m++; throw Object.assign(new Error("syntax error"), { code: "42601" }); };
  expect(retryDead(bad)).rejects.toThrow("syntax error");
  expect(m).toBe(1);
});

test("isReadOnly: only plain reads are safe to re-send after a dead connection (a write may have landed)", () => {
  expect(isReadOnly("SELECT 1")).toBe(true);
  expect(isReadOnly({ text: "  select * from users" })).toBe(true);
  expect(isReadOnly("WITH x AS (SELECT 1) SELECT * FROM x")).toBe(true);
  expect(isReadOnly("WITH x AS (DELETE FROM t RETURNING *) SELECT * FROM x")).toBe(false);
  expect(isReadOnly("INSERT INTO t VALUES (1)")).toBe(false);
  expect(isReadOnly("UPDATE t SET a = 1")).toBe(false);
  expect(isReadOnly("SELECT pg_advisory_xact_lock(1); DELETE FROM t")).toBe(false);
});

test("afterCommit: runs after COMMIT, never after ROLLBACK; outside a transaction runs at once (B-32)", async () => {
  const ran: string[] = [];
  await withTx(async (c) => {
    afterCommit(c, () => ran.push("ok"));
    expect(ran).toEqual([]);
  });
  expect(ran).toEqual(["ok"]);
  await withTx(async (c) => {
    afterCommit(c, () => ran.push("rolled back"));
    throw new Error("boom");
  }).catch(() => {});
  expect(ran).toEqual(["ok"]);
  afterCommit(pool(), () => ran.push("now"));
  expect(ran).toEqual(["ok", "now"]);
});

test("audit: a throwing after-commit callback doesn't fail the committed write", async () => {
  const r = await withTx(async (c) => {
    afterCommit(c, () => { throw new Error("ping failed"); });
    return 42;
  });
  expect(r).toBe(42);
});

test("hunt #84: a connect timeout is not retried (fails at 10 s, not 20 s)", async () => {
  let n = 0;
  const slow = async () => { n++; throw new Error("Connection terminated due to connection timeout"); };
  await expect(retryDead(slow)).rejects.toThrow("timeout");
  expect(n).toBe(1);
});

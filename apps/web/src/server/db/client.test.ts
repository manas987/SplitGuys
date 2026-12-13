import { expect, test } from "bun:test";
import { poolConfig, retryDead } from "./client";

test("local URL: no ssl; small pool from PG_POOL_MAX; short idle timeout", () => {
  const c = poolConfig("postgres://u:p@localhost:5435/db", 3);
  expect(c).toEqual({ connectionString: "postgres://u:p@localhost:5435/db", max: 3, idleTimeoutMillis: 10_000, ssl: undefined });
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

import { expect, test } from "bun:test";
import { poolConfig } from "./client";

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

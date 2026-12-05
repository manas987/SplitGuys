import { expect, test } from "bun:test";
import { EnvSchema } from "./env";

test("parses a full env and coerces TRUST_PROXY", () => {
  const e = EnvSchema.parse({
    DATABASE_URL: "postgres://u:p@h:5432/db",
    APP_ORIGIN: "https://app.example",
    RECEIPTS_DIR: "/tmp/r",
    TRUST_PROXY: "true",
  });
  expect(e).toEqual({
    DATABASE_URL: "postgres://u:p@h:5432/db",
    APP_ORIGIN: "https://app.example",
    RECEIPTS_DIR: "/tmp/r",
    MOBILE_RELEASES_DIR: "../mobile/dist",
    TRUST_PROXY: true,
  });
});

test("defaults everything except DATABASE_URL", () => {
  const e = EnvSchema.parse({ DATABASE_URL: "postgres://x/y" });
  expect(e.APP_ORIGIN).toBe("http://localhost:3000");
  expect(e.RECEIPTS_DIR).toBe("./.data/receipts");
  expect(e.MOBILE_RELEASES_DIR).toBe("../mobile/dist");
  expect(e.TRUST_PROXY).toBe(false);
});

test("rejects missing DATABASE_URL, bad origin, bad TRUST_PROXY", () => {
  expect(EnvSchema.safeParse({}).success).toBe(false);
  expect(
    EnvSchema.safeParse({ DATABASE_URL: "postgres://x/y", APP_ORIGIN: "nope" })
      .success,
  ).toBe(false);
  expect(
    EnvSchema.safeParse({ DATABASE_URL: "postgres://x/y", TRUST_PROXY: "yes" })
      .success,
  ).toBe(false);
});

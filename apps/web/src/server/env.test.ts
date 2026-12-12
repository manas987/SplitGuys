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
    TRUST_PROXY: true,
    PG_POOL_MAX: 5,
  });
});

test("defaults everything except DATABASE_URL", () => {
  const e = EnvSchema.parse({ DATABASE_URL: "postgres://x/y" });
  expect(e.APP_ORIGIN).toBe("http://localhost:3000");
  expect(e.RECEIPTS_DIR).toBe("./.data/receipts");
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

test("mail vars are optional and may be blank (as in .env.example)", () => {
  expect(() => EnvSchema.parse({ DATABASE_URL: "postgres://x/y", RESEND_API_KEY: "", MAIL_FROM: "", MAIL_OUTBOX_DIR: "" })).not.toThrow();
});

test("deploy vars: PG_POOL_MAX coerces (default 5); blob token, unpooled URL, Play Store URL optional/blank", () => {
  const e = EnvSchema.parse({
    DATABASE_URL: "postgres://x/y",
    PG_POOL_MAX: "3",
    BLOB_READ_WRITE_TOKEN: "",
    DATABASE_URL_UNPOOLED: "",
    NEXT_PUBLIC_PLAY_STORE_URL: "",
  });
  expect(e.PG_POOL_MAX).toBe(3);
  expect(EnvSchema.parse({ DATABASE_URL: "postgres://x/y" }).PG_POOL_MAX).toBe(5);
  expect(EnvSchema.safeParse({ DATABASE_URL: "postgres://x/y", PG_POOL_MAX: "0" }).success).toBe(false);
  expect(EnvSchema.safeParse({ DATABASE_URL: "postgres://x/y", NEXT_PUBLIC_PLAY_STORE_URL: "nope" }).success).toBe(false);
});

test("APP_ORIGIN is normalised to a bare origin: pasted whitespace, quotes, trailing slash or path don't break the CSRF check", () => {
  for (const v of [" https://app.example/ \n", '"https://app.example"', "https://APP.example/login"])
    expect(EnvSchema.parse({ DATABASE_URL: "postgres://x/y", APP_ORIGIN: v }).APP_ORIGIN).toBe("https://app.example");
});

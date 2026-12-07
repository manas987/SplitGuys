import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resetMailWarning, sendMail } from "./mail";

// apps/web/.env may hold a real RESEND_API_KEY: every test sets the mail env explicitly.
const KEYS = ["RESEND_API_KEY", "MAIL_FROM", "MAIL_OUTBOX_DIR", "NODE_ENV"] as const;
const saved: Record<string, string | undefined> = {};
const penv = process.env as Record<string, string | undefined>; // NODE_ENV is typed read-only
let dir: string;
const msg = { to: "a@friends.io", subject: "Hi", text: "plain", html: "<p>hi</p>" };
const outbox = () => readdirSync(dir).map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
const stubFetch = () => mock(async (_url: string, _init: RequestInit) => new Response("{}", { status: 200 }));

beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k];
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_FROM;
  dir = mkdtempSync(join(tmpdir(), "outbox-"));
  process.env.MAIL_OUTBOX_DIR = dir;
  resetMailWarning();
  spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  for (const k of KEYS) saved[k] === undefined ? delete process.env[k] : (penv[k] = saved[k]);
  rmSync(dir, { recursive: true, force: true });
  mock.restore();
});

test("no Resend config → writes the message as JSON to the outbox", async () => {
  const f = stubFetch();
  await sendMail(msg, { fetch: f as unknown as typeof fetch });
  expect(f).not.toHaveBeenCalled();
  expect(outbox()).toEqual([expect.objectContaining(msg)]);
  expect(readdirSync(dir)[0]).toMatch(/^\d+-[0-9a-f-]{36}\.json$/);
});

test("Resend configured + injected fetch → POSTs to Resend with the right headers/body, and still writes the outbox outside production", async () => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.MAIL_FROM = "App <no-reply@example.com>";
  const f = stubFetch();
  await sendMail(msg, { fetch: f as unknown as typeof fetch });
  expect(f).toHaveBeenCalledTimes(1);
  const [url, init] = f.mock.calls[0]!;
  expect(url).toBe("https://api.resend.com/emails");
  expect(init.method).toBe("POST");
  expect(init.headers).toEqual({ authorization: "Bearer re_test", "content-type": "application/json" });
  expect(JSON.parse(init.body as string)).toEqual({
    from: "App <no-reply@example.com>", to: ["a@friends.io"], subject: "Hi", text: "plain", html: "<p>hi</p>",
  });
  expect(outbox()).toHaveLength(1);
});

test("reserved, undeliverable recipients (RFC 2606: example.com/.test/.invalid…) never go to Resend, only the outbox", async () => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.MAIL_FROM = "App <no-reply@friends.io>";
  const f = stubFetch();
  for (const to of ["alice@example.com", "x@sub.example.org", "m1@e2e.test", "deleted+1@invalid", "a@foo.example"])
    await sendMail({ ...msg, to }, { fetch: f as unknown as typeof fetch });
  expect(f).not.toHaveBeenCalled();
  expect(outbox()).toHaveLength(5);
});

test("Resend error status rejects", async () => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.MAIL_FROM = "a@example.com";
  const f = mock(async () => new Response("bad", { status: 422 }));
  await expect(sendMail(msg, { fetch: f as unknown as typeof fetch })).rejects.toThrow("422");
});

test("under NODE_ENV=test the real Resend transport is never used without an injected fetch", async () => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.MAIL_FROM = "a@example.com";
  penv.NODE_ENV = "test";
  const real = spyOn(globalThis, "fetch");
  await sendMail(msg);
  expect(real).not.toHaveBeenCalled();
  expect(outbox()).toHaveLength(1);
});

test("production: Resend only, no outbox unless MAIL_OUTBOX_DIR is set", async () => {
  penv.NODE_ENV = "production";
  process.env.RESEND_API_KEY = "re_test";
  process.env.MAIL_FROM = "a@example.com";
  const f = stubFetch();
  await sendMail(msg, { fetch: f as unknown as typeof fetch });
  expect(outbox()).toHaveLength(1); // explicit MAIL_OUTBOX_DIR (e.g. e2e prod build) still writes
  rmSync(dir, { recursive: true, force: true });
  delete process.env.MAIL_OUTBOX_DIR;
  await sendMail(msg, { fetch: f as unknown as typeof fetch });
  expect(f).toHaveBeenCalledTimes(2);
});

test("production with no transport: warns once, drops, never logs the content", async () => {
  penv.NODE_ENV = "production";
  delete process.env.MAIL_OUTBOX_DIR;
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  const info = console.info as ReturnType<typeof spyOn>;
  await sendMail(msg);
  await sendMail(msg);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(JSON.stringify([warn.mock.calls, info.mock.calls])).not.toContain("plain");
});

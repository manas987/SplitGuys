import { describe, expect, test } from "bun:test";
import { appOrigins, checkOrigin } from "./origin";

const APP = "http://localhost:3000";
const req = (headers: Record<string, string>) =>
  new Request(`${APP}/api/x`, { method: "POST", headers });

describe("checkOrigin", () => {
  test("only a Bearer header auth would accept skips the check; a malformed one falls back to the Origin rule (B-31)", () => {
    expect(checkOrigin(req({ authorization: "Bearer tok" }), APP)).toBe(true);
    expect(checkOrigin(req({ authorization: "Bearer a b", origin: "https://evil.example", cookie: "sw_session=t" }), APP)).toBe(false);
  });

  test("matching Origin passes", () => {
    expect(checkOrigin(req({ origin: APP }), APP)).toBe(true);
    expect(checkOrigin(req({ origin: APP, cookie: "sw_session=t" }), APP)).toBe(true);
  });

  test("foreign Origin is rejected, with or without a cookie (login CSRF)", () => {
    expect(checkOrigin(req({ origin: "https://evil.example" }), APP)).toBe(false);
    expect(checkOrigin(req({ origin: "https://evil.example", cookie: "sw_session=t" }), APP)).toBe(false);
  });

  test("lookalike origins are rejected", () => {
    for (const o of [
      "http://localhost:3000.evil.example",
      "http://localhost:30000",
      "https://localhost:3000",
      "http://localhost",
      "http://LOCALHOST:3000x",
      `${APP}/`,
    ])
      expect(checkOrigin(req({ origin: o }), APP)).toBe(false);
  });

  test('"null" Origin (sandboxed iframe, file://) is rejected', () => {
    expect(checkOrigin(req({ origin: "null" }), APP)).toBe(false);
    expect(checkOrigin(req({ origin: "null", cookie: "sw_session=t" }), APP)).toBe(false);
  });

  test("missing Origin: rejected with a session cookie, allowed without (mobile login)", () => {
    expect(checkOrigin(req({ cookie: "sw_session=t" }), APP)).toBe(false);
    expect(checkOrigin(req({ cookie: "a=1; sw_session=t; b=2" }), APP)).toBe(false);
    expect(checkOrigin(req({}), APP)).toBe(true);
    expect(checkOrigin(req({ cookie: "other=1; not_sw_session=x" }), APP)).toBe(true);
  });

  test("Bearer auth skips the check (no ambient credential)", () => {
    expect(checkOrigin(req({ authorization: "Bearer abc" }), APP)).toBe(true);
    expect(checkOrigin(req({ authorization: "Bearer abc", origin: "https://evil.example" }), APP)).toBe(true);
  });

  test("non-Bearer Authorization does not skip", () => {
    expect(checkOrigin(req({ authorization: "Basic abc", origin: "https://evil.example" }), APP)).toBe(false);
    expect(checkOrigin(req({ authorization: "Bearer ", cookie: "sw_session=t" }), APP)).toBe(false);
  });
});

describe("appOrigins", () => {
  test("APP_ORIGIN plus the deployment's own Vercel domains, so a typo in APP_ORIGIN can't lock sign-in out", () => {
    const env = { VERCEL_PROJECT_PRODUCTION_URL: "split-guys-wine.vercel.app", VERCEL_URL: "split-guys-abc123.vercel.app", VERCEL_BRANCH_URL: "split-guys-wine.vercel.app" };
    expect(appOrigins("https://typo.example", env)).toEqual(["https://typo.example", "https://split-guys-wine.vercel.app", "https://split-guys-abc123.vercel.app"]);
  });
  test("off Vercel it is just APP_ORIGIN", () => {
    expect(appOrigins(APP, {})).toEqual([APP]);
  });
  test("checkOrigin accepts any listed origin and still rejects others", () => {
    const list = [APP, "https://split-guys-wine.vercel.app"];
    expect(checkOrigin(req({ origin: "https://split-guys-wine.vercel.app" }), list)).toBe(true);
    expect(checkOrigin(req({ origin: APP }), list)).toBe(true);
    expect(checkOrigin(req({ origin: "https://split-guys-wine.vercel.app.evil.example" }), list)).toBe(false);
  });
});

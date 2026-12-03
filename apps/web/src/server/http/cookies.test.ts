import { afterEach, expect, test } from "bun:test";
import {
  SESSION_COOKIE,
  clearSessionCookie,
  readCookie,
  sessionCookie,
} from "./cookies";

const origin = process.env.APP_ORIGIN;
afterEach(() => {
  process.env.APP_ORIGIN = origin;
});

test("session cookie flags (no Secure on http origin)", () => {
  process.env.APP_ORIGIN = "http://localhost:3000";
  expect(sessionCookie("tok")).toBe(
    "sw_session=tok; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000",
  );
});

test("Secure when APP_ORIGIN is https", () => {
  process.env.APP_ORIGIN = "https://split.example";
  expect(sessionCookie("tok")).toEndWith("; Secure");
  expect(clearSessionCookie()).toContain("Secure");
});

test("clear cookie expires immediately", () => {
  expect(clearSessionCookie()).toStartWith("sw_session=; ");
  expect(clearSessionCookie()).toContain("Max-Age=0");
});

test("readCookie", () => {
  expect(SESSION_COOKIE).toBe("sw_session");
  expect(readCookie("a=1; sw_session=abc; b=2", "sw_session")).toBe("abc");
  expect(readCookie("xsw_session=abc", "sw_session")).toBeNull();
  expect(readCookie(null, "sw_session")).toBeNull();
});

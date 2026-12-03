import { expect, test } from "bun:test";
import { resolveApiUrl } from "./env";

test("defaults to the emulator host loopback on android", () => {
  expect(resolveApiUrl(undefined, "android")).toBe("http://10.0.2.2:3000");
  expect(resolveApiUrl("", "android")).toBe("http://10.0.2.2:3000");
});

test("defaults to localhost elsewhere", () => {
  expect(resolveApiUrl(undefined, "ios")).toBe("http://localhost:3000");
});

test("uses EXPO_PUBLIC_API_URL when set, without a trailing slash", () => {
  expect(resolveApiUrl("http://192.168.1.5:3000/", "android")).toBe("http://192.168.1.5:3000");
});

test("rejects a non-URL", () => {
  expect(() => resolveApiUrl("not a url", "android")).toThrow();
});

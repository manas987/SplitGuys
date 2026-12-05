import { expect, test } from "bun:test";
import { releaseApiUrl, resolveApiUrl } from "./env";

test("defaults to the emulator host loopback on android", () => {
  expect(resolveApiUrl(undefined, "android")).toBe("http://10.0.2.2:3000");
  expect(resolveApiUrl("", "android")).toBe("http://10.0.2.2:3000");
});

test("defaults to localhost elsewhere", () => {
  expect(resolveApiUrl(undefined, "ios")).toBe("http://localhost:3000");
});

test("uses EXPO_PUBLIC_API_URL when set, without a trailing slash", () => {
  expect(resolveApiUrl("https://192.168.1.5:3000/", "android")).toBe("https://192.168.1.5:3000");
});

test("rejects a non-URL", () => {
  expect(() => resolveApiUrl("not a url", "android")).toThrow();
});

test("rejects plain http for a non-local host", () => {
  expect(() => resolveApiUrl("http://192.168.1.5:3000", "android")).toThrow(/https/);
  expect(() => resolveApiUrl("http://api.example.com", "ios")).toThrow(/https/);
});

test("allows http only for the emulator loopback and localhost", () => {
  expect(resolveApiUrl("http://10.0.2.2:3000", "android")).toBe("http://10.0.2.2:3000");
  expect(resolveApiUrl("http://localhost:3000/", "ios")).toBe("http://localhost:3000");
});

test("accepts https for any host", () => {
  expect(resolveApiUrl("https://api.example.com/", "android")).toBe("https://api.example.com");
});

test("rejects non-http(s) schemes", () => {
  expect(() => resolveApiUrl("ftp://api.example.com", "android")).toThrow();
});

test("release build requires an explicit https API URL", () => {
  expect(() => releaseApiUrl(undefined, false)).toThrow(/EXPO_PUBLIC_API_URL/);
  expect(() => releaseApiUrl("", false)).toThrow(/EXPO_PUBLIC_API_URL/);
  expect(() => releaseApiUrl("http://10.0.2.2:3000", false)).toThrow(/https/);
  expect(() => releaseApiUrl("https://localhost:3000", false)).toThrow(/local/);
  expect(releaseApiUrl("https://api.example.com/", false)).toBe("https://api.example.com");
});

test("SPLITWISE_LOCAL_BUILD allows the emulator/localhost fallback, still not http elsewhere", () => {
  expect(releaseApiUrl(undefined, true)).toBe("http://10.0.2.2:3000");
  expect(releaseApiUrl("http://localhost:3000", true)).toBe("http://localhost:3000");
  expect(() => releaseApiUrl("http://api.example.com", true)).toThrow(/https/);
});

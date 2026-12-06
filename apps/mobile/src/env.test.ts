import { expect, test } from "bun:test";
import { isLocalHost, releaseApiUrl, resolveApiUrl } from "./env";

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
  expect(() => resolveApiUrl("http://8.8.8.8:3000", "android")).toThrow(/https/);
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

test("isLocalHost: emulator loopback, localhost and private LAN IPv4 only", () => {
  for (const h of ["10.0.2.2", "localhost", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.17"]) expect(isLocalHost(h)).toBe(true);
  for (const h of ["8.8.8.8", "172.15.0.1", "172.32.0.1", "192.169.1.1", "11.0.0.1", "api.example.com", "192.168.1.17.evil.com", "10.0.0.256"]) expect(isLocalHost(h)).toBe(false);
});

test("SPLITWISE_LOCAL_BUILD allows http to a private LAN host (real phone on Wi-Fi)", () => {
  expect(releaseApiUrl("http://192.168.1.17:3000", true)).toBe("http://192.168.1.17:3000");
  expect(releaseApiUrl("http://10.0.0.5:3000", true)).toBe("http://10.0.0.5:3000");
  expect(releaseApiUrl("http://172.20.1.1:3000", true)).toBe("http://172.20.1.1:3000");
  expect(() => releaseApiUrl("http://8.8.8.8:3000", true)).toThrow(/https/);
});

test("without SPLITWISE_LOCAL_BUILD a LAN host is rejected, http or https", () => {
  expect(() => releaseApiUrl("http://192.168.1.17:3000", false)).toThrow(/https/);
  expect(() => releaseApiUrl("https://192.168.1.17:3000", false)).toThrow(/local/);
});

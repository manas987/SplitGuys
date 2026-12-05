import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GET } from "@/app/api/download/android/route";
import { resetRateLimits } from "../../security/rateLimit";
import { call, errCode } from "../../test/http";

let dir: string;
const prev = process.env.MOBILE_RELEASES_DIR;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sw-dl-"));
  process.env.MOBILE_RELEASES_DIR = dir;
  resetRateLimits();
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  if (prev === undefined) delete process.env.MOBILE_RELEASES_DIR;
  else process.env.MOBILE_RELEASES_DIR = prev;
});

test("no build → 404 in the standard error shape", async () => {
  const r = await call(GET);
  expect(r.status).toBe(404);
  expect(await errCode(r)).toBe("NOT_FOUND");
  rmSync(dir, { recursive: true });
  expect((await call(GET)).status).toBe(404);
});

test("streams the latest APK with download headers, no auth", async () => {
  writeFileSync(join(dir, "splitwise-1.0.0-arm64.apk"), "old");
  writeFileSync(join(dir, "splitwise-1.1.0-arm64.apk"), "PK\x03\x04 newest");
  const r = await call(GET);
  expect(r.status).toBe(200);
  expect(r.headers.get("content-type")).toBe("application/vnd.android.package-archive");
  expect(r.headers.get("content-disposition")).toBe('attachment; filename="splitwise-1.1.0-arm64.apk"');
  expect(r.headers.get("content-length")).toBe("11");
  expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  expect(r.headers.get("cache-control")).toBe("public, max-age=300");
  expect(await r.text()).toBe("PK\x03\x04 newest");
});

test("rate limited per client behind a trusted proxy", async () => {
  process.env.TRUST_PROXY = "true";
  try {
    writeFileSync(join(dir, "splitwise-1.0.0-arm64.apk"), "x");
    const from = (ip: string) => ({ headers: { "x-forwarded-for": ip } });
    for (let i = 0; i < 20; i++) await (await call(GET, from("1.1.1.1"))).body?.cancel();
    const r = await call(GET, from("1.1.1.1"));
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBeTruthy();
    expect((await call(GET, from("2.2.2.2"))).status).toBe(200);
  } finally {
    delete process.env.TRUST_PROXY;
  }
});

test("no TRUST_PROXY → no limit (one shared bucket would lock everyone out)", async () => {
  writeFileSync(join(dir, "splitwise-1.0.0-arm64.apk"), "x");
  for (let i = 0; i < 25; i++) {
    const r = await call(GET);
    expect(r.status).toBe(200);
    await r.body?.cancel();
  }
});

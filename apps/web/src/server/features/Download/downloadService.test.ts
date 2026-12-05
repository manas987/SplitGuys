import { afterEach, beforeEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { latestRelease, releasesDir } from "./downloadService";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sw-releases-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const put = (name: string, body: string | Buffer = "apk") => writeFileSync(join(dir, name), body);
const sha = (b: string | Buffer) => createHash("sha256").update(b).digest("hex");

test("missing or empty dir → null", async () => {
  expect(await latestRelease(join(dir, "nope"))).toBeNull();
  expect(await latestRelease(dir)).toBeNull();
});

test("picks the highest semver numerically, not lexically", async () => {
  for (const v of ["1.2.0", "1.10.0", "1.9.9", "0.99.99"]) put(`splitwise-${v}-arm64.apk`, v);
  const r = await latestRelease(dir);
  expect(r?.fileName).toBe("splitwise-1.10.0-arm64.apk");
  expect(r?.version).toBe("1.10.0");
  expect(r?.size).toBe(6);
});

test("ignores anything not matching the strict pattern", async () => {
  for (const n of ["splitwise-9.0.0-arm64.apk.bak", "splitwise-9.0.0-x86.apk", "Splitwise-9.0.0-arm64.apk",
    "splitwise-9.0-arm64.apk", "evil-splitwise-9.0.0-arm64.apk", "splitwise-9.0.0-arm64.apk.sha256"]) put(n);
  mkdirSync(join(dir, "splitwise-8.0.0-arm64.apk")); // a directory with a matching name
  expect(await latestRelease(dir)).toBeNull();
  put("splitwise-1.0.0-arm64.apk");
  expect((await latestRelease(dir))?.fileName).toBe("splitwise-1.0.0-arm64.apk");
});

test("checksum comes from a valid .sha256 sidecar (sha256sum format)", async () => {
  const fake = "a".repeat(64);
  put("splitwise-1.0.0-arm64.apk", "real bytes");
  put("splitwise-1.0.0-arm64.apk.sha256", `${fake.toUpperCase()}  splitwise-1.0.0-arm64.apk\n`);
  expect((await latestRelease(dir))?.sha256).toBe(fake);
});

test("garbage sidecar → computed checksum", async () => {
  put("splitwise-1.0.0-arm64.apk", "real bytes");
  put("splitwise-1.0.0-arm64.apk.sha256", "not a hash");
  expect((await latestRelease(dir))?.sha256).toBe(sha("real bytes"));
});

test("no sidecar → computed once, cached by mtime", async () => {
  const p = join(dir, "splitwise-2.0.0-arm64.apk");
  put("splitwise-2.0.0-arm64.apk", "one");
  const t = new Date("2026-01-01T00:00:00Z");
  utimesSync(p, t, t);
  expect((await latestRelease(dir))?.sha256).toBe(sha("one"));
  put("splitwise-2.0.0-arm64.apk", "two");
  utimesSync(p, t, t); // same mtime → cache hit
  expect((await latestRelease(dir))?.sha256).toBe(sha("one"));
  const t2 = new Date("2026-02-01T00:00:00Z");
  utimesSync(p, t2, t2);
  expect((await latestRelease(dir))?.sha256).toBe(sha("two"));
});

test("releasesDir: env override, else <repo>/apps/mobile/dist", () => {
  const prev = process.env.MOBILE_RELEASES_DIR;
  process.env.MOBILE_RELEASES_DIR = dir;
  expect(releasesDir()).toBe(dir);
  delete process.env.MOBILE_RELEASES_DIR;
  expect(releasesDir()).toMatch(/apps\/mobile\/dist$/);
  if (prev !== undefined) process.env.MOBILE_RELEASES_DIR = prev;
});

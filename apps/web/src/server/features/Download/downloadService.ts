// Finds the newest Android release in MOBILE_RELEASES_DIR. Filenames come from readdir + a strict pattern, never user input.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "../../env";

const APK = /^splitwise-([0-9]+)\.([0-9]+)\.([0-9]+)-arm64\.apk$/;
const HEX = /^([0-9a-f]{64})(\s|$)/i;

export type Release = { fileName: string; version: string; size: number; sha256: string };

/** Relative paths resolve against the server cwd (apps/web), so the default is <repo>/apps/mobile/dist. */
export const releasesDir = () => resolve(env().MOBILE_RELEASES_DIR);

/** Highest-version matching regular file, or null (missing dir included). */
export async function latestApk(dir: string): Promise<{ fileName: string; version: string; path: string } | null> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  let best: { fileName: string; v: number[] } | null = null;
  for (const e of entries) {
    const m = APK.exec(e.name);
    if (!m || !e.isFile()) continue;
    const v = m.slice(1, 4).map(Number);
    if (!best || (v[0]! - best.v[0]! || v[1]! - best.v[1]! || v[2]! - best.v[2]!) > 0) best = { fileName: e.name, v };
  }
  return best && { fileName: best.fileName, version: best.v.join("."), path: join(dir, best.fileName) };
}

// ponytail: single-entry cache (one APK served at a time); key includes mtime+size so a rebuilt file rehashes.
let cache: { key: string; sha256: string } | null = null;

async function checksum(path: string, mtimeMs: number, size: number): Promise<string> {
  const side = await readFile(`${path}.sha256`, "utf8").catch(() => "");
  const m = HEX.exec(side.trim());
  if (m) return m[1]!.toLowerCase();
  const key = `${path}:${mtimeMs}:${size}`;
  if (cache?.key === key) return cache.sha256;
  const h = createHash("sha256");
  for await (const chunk of createReadStream(path)) h.update(chunk);
  cache = { key, sha256: h.digest("hex") };
  return cache.sha256;
}

export async function latestRelease(dir = releasesDir()): Promise<Release | null> {
  const apk = await latestApk(dir);
  if (!apk) return null;
  const s = await stat(apk.path).catch(() => null);
  if (!s) return null;
  return { fileName: apk.fileName, version: apk.version, size: s.size, sha256: await checksum(apk.path, s.mtimeMs, s.size) };
}

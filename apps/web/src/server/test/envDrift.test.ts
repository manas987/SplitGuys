// Fails if apps/web reads an env var that apps/web/.env.example doesn't document.
import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { EnvSchema } from "../env";

const WEB = join(import.meta.dir, "../../..");
const BUILTIN = new Set(["NODE_ENV", "CI"]); // set by the runtime/CI, not by .env
const SKIP = new Set([
  "node_modules",
  ".next",
  ".turbo",
  ".data",
  "test-results",
  "playwright-report",
]);

function* files(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (/\.(ts|tsx|mjs|js)$/.test(e.name) && !e.name.endsWith(".test.ts"))
      yield p;
  }
}

const documented = new Set(
  readFileSync(join(WEB, ".env.example"), "utf8")
    .split("\n")
    .map((l) => l.split("=")[0]!.trim())
    .filter((k) => k && !k.startsWith("#")),
);

test("every process.env read in apps/web is in .env.example", () => {
  const missing = new Set<string>();
  for (const f of files(WEB)) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(
      /process\.env(?:\.([A-Z_][A-Z0-9_]*)|\[["']([A-Z_][A-Z0-9_]*)["']\])/g,
    )) {
      const key = (m[1] ?? m[2])!;
      if (!documented.has(key) && !BUILTIN.has(key))
        missing.add(`${key} (${f.slice(WEB.length + 1)})`);
    }
  }
  expect([...missing]).toEqual([]);
});

test("every EnvSchema key is in .env.example", () => {
  expect(
    Object.keys(EnvSchema.shape).filter((k) => !documented.has(k)),
  ).toEqual([]);
});

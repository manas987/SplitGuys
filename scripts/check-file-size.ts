// Fails (exit 1) listing every source file over MAX_LINES. Runs first in `bun run test`.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MAX_LINES = 300;
const EXTENSIONS = /\.(ts|tsx|sql|css)$/;
const SKIP_DIRS = new Set(["node_modules", ".next", "android", "ios", ".git", ".turbo", ".expo"]);

export function lineCount(text: string): number {
  if (text === "") return 0;
  return text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
}

function* sourceFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* sourceFiles(path);
    } else if (EXTENSIONS.test(entry.name)) {
      yield path;
    }
  }
}

// Self-test runs on every invocation, so the checker can never silently rot.
const fixture = (n: number) => "x\n".repeat(n);
if (lineCount(fixture(300)) > MAX_LINES || lineCount(fixture(301)) <= MAX_LINES) {
  console.error("check-file-size self-test failed: 300 lines must pass, 301 must fail");
  process.exit(1);
}

const root = join(import.meta.dir, "..");
const offenders = [...sourceFiles(root)]
  .map((path) => ({ path: path.slice(root.length + 1), lines: lineCount(readFileSync(path, "utf8")) }))
  .filter((f) => f.lines > MAX_LINES);

if (offenders.length > 0) {
  console.error(`Files over ${MAX_LINES} lines:`);
  for (const f of offenders) console.error(`  ${f.path} (${f.lines})`);
  process.exit(1);
}
console.log(`check-size: all source files <= ${MAX_LINES} lines`);

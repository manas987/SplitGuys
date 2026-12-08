// Guards UI copy against filler and promises the app doesn't keep: scans every screen's source.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = import.meta.dir;
const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !f.includes(".test.")).map((f) => join(root, f));
const code = (f: string) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

const BANNED = [
  /\bcalm(ly)?\b/i, /\btidy\b/, /Thanks for (using|splitting)/, /keep the tally/, /all square/, /Danger zone/, /"Log in"|Log in or/,
  /send an invite/, // no invite email exists; the only mail is the sign-in code
  /receipts are removed/, // receipts stay in others' history, anonymized
  /Delete \$\{group[^\n]*restore it from Activity/, // deleted groups are restored from group settings
  /["'>][^"'<>]*\s—\s[^"'<>]*["'<]/,
];

test("no filler, mood words, untrue promises or long dashes in UI copy", () => {
  const hits = files.flatMap((f) => BANNED.filter((re) => re.test(code(f))).map((re) => `${f.slice(root.length + 1)}: ${re}`));
  expect(hits).toEqual([]);
});

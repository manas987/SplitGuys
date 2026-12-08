// Guards UI copy against filler and placeholders: scans the source of every page and component.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["views", "components", "app"].map((d) => join(import.meta.dir, d));
const files = ROOTS.flatMap((r) => readdirSync(r, { recursive: true, encoding: "utf8" }).map((f) => join(r, f)))
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.|\/api\//.test(f));
/** Source with comments removed, so only strings and markup are checked. */
const code = (f: string) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

const BANNED = [/\bcalm(ly)?\b/i, /\bquiet\b/i, /No ads, ever/, /Danger zone/, /Thanks for splitting/, /Nothing out here/, /restore it from these settings/, /href="https:\/\/github\.com\/"/, /["'>][^"'<>]*\s—\s[^"'<>]*["'<]/];

test("no filler, mood words, placeholder links or long dashes in UI copy", () => {
  const hits = files.flatMap((f) => BANNED.filter((re) => re.test(code(f))).map((re) => `${f.split("/src/")[1]}: ${re}`));
  expect(hits).toEqual([]);
});

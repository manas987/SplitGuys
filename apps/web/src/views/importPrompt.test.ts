// A new user lands on an empty Groups page with no hint that Splitwise groups can be imported.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

test("the empty Groups page links to the Splitwise importer", () => {
  const src = readFileSync(new URL("./GroupsView.tsx", import.meta.url), "utf8");
  expect(src).toContain('href="/import"');
});

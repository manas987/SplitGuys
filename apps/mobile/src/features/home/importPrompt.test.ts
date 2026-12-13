// New users can't know Splitwise import exists unless every empty Home tab offers it.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

test("both Home empty states (friends and groups) link to the Splitwise importer", () => {
  const src = readFileSync(new URL("./HomeScreen.tsx", import.meta.url), "utf8");
  expect(src.match(/router\.push\("\/import"\)/g)?.length).toBe(2);
});

test("the empty Groups tab links to the Splitwise importer", () => {
  const src = readFileSync(new URL("../groups/GroupsScreen.tsx", import.meta.url), "utf8");
  expect(src).toContain('testID: "groups-empty-import"');
  expect(src).toContain('router.push("/import")');
});

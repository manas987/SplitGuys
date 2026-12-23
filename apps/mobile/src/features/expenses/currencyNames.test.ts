import { expect, test } from "bun:test";
import { CURRENCIES } from "@repo/core";
import { readFileSync } from "node:fs";

test("hunt #98: every currency has a name in the picker (so it can be found by name)", () => {
  const src = readFileSync(new URL("./PickerSheets.tsx", import.meta.url), "utf8");
  for (const c of CURRENCIES) expect(src).toMatch(new RegExp(`\\b${c.code}: "`));
});

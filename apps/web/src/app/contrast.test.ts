// WCAG AA guard for the color tokens in globals.css (audit #1, #2, #21). Text pairs need 4.5:1.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1]!, m[2]!.toLowerCase()]));
}

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x! + 0.05) / (y! + 0.05);
};

const PAIRS: [fg: string, bg: string][] = [
  ["owe", "surface"], ["owe", "owe-bg"], ["owe", "bg"],
  ["owed", "surface"], ["owed", "owed-bg"], ["owed", "bg"],
  ["text-muted", "bg"], ["text-muted", "surface"], ["text-muted", "bg-subtle"],
  ["settled", "bg-subtle"],
  ["danger", "danger-bg"], ["danger", "surface"],
  ["on-ink", "ink"], ["text", "bg"],
];

const light = block(":root {");
const dark = block('[data-theme="dark"] {');

test("ratio() matches known WCAG values", () => {
  expect(ratio("#000000", "#ffffff")).toBeCloseTo(21, 1);
  expect(ratio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
});

for (const [name, t] of [["light", light], ["dark", dark]] as const) {
  for (const [fg, bg] of PAIRS) {
    test(`${name}: --${fg} on --${bg} is at least 4.5:1`, () => {
      expect(t[fg]).toBeDefined();
      expect(t[bg]).toBeDefined();
      expect(ratio(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
    });
  }
}

test("large display money keeps 3:1 (AA large text)", () => {
  for (const t of [light, dark]) {
    expect(ratio(t["owe-display"]!, t.surface!)).toBeGreaterThanOrEqual(3);
    expect(ratio(t["owed-display"]!, t.surface!)).toBeGreaterThanOrEqual(3);
  }
});

test("the two dark-mode blocks (media query + data-theme) stay identical", () => {
  const media = css.slice(css.indexOf("@media (prefers-color-scheme: dark)"));
  const mediaBlock = Object.fromEntries(
    [...media.slice(0, media.indexOf("}\n}")).matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1]!, m[2]!.toLowerCase()]),
  );
  expect(mediaBlock).toEqual(dark);
});

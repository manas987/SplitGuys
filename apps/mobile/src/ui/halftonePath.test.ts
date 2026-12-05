import { expect, test } from "bun:test";
import { halftonePath } from "./halftonePath";

test("halftonePath draws circles, more ink lower down", () => {
  const top = halftonePath(200, 40, 10).split("M").length;
  const d = halftonePath(200, 160, 10);
  expect(d.startsWith("M")).toBe(true);
  expect(d.split("M").length).toBeGreaterThan(top);
  expect(halftonePath(200, 160, 10)).toBe(d); // deterministic
});

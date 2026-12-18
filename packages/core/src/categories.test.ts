import { expect, test } from "bun:test";
import { CATEGORIES, isCategory, suggestCategory } from "./categories";

test("general exists", () => {
  expect(isCategory("general")).toBe(true);
  expect(CATEGORIES.find((c) => c.id === "general")).toBeDefined();
});
test("ids unique", () => {
  expect(new Set(CATEGORIES.map((c) => c.id)).size).toBe(CATEGORIES.length);
});
test("unknown id rejected", () => {
  expect(isCategory("nope")).toBe(false);
  expect(isCategory("toString")).toBe(false);
});

test("suggestCategory maps description keywords to a category", () => {
  expect(suggestCategory("Taxi to airport")).toBe("taxi");
  expect(suggestCategory("dinner at Thalassa")).toBe("dining_out");
  expect(suggestCategory("Hotel")).toBe("hotel");
  expect(suggestCategory("Electricity bill")).toBe("electricity");
  expect(suggestCategory("Uber home")).toBe("taxi");
  expect(suggestCategory("Something odd")).toBeNull();
});

import { expect, test } from "bun:test";
import { ratesLabel } from "./fx.ts";

test("hunt #86: old rates say their date", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  expect(ratesLabel("2026-12-22T00:00:00Z", now)).toBe("today’s rates");
  expect(ratesLabel("2026-12-10T00:00:00Z", now)).toBe("rates from 2026-12-10");
  expect(ratesLabel(undefined, now)).toBe("today’s rates");
});

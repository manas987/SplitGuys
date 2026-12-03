import { expect, test } from "bun:test";
import { amountTone, amountText } from "./amountFormat";

test("tone follows the sign", () => {
  expect(amountTone(1n)).toBe("owed");
  expect(amountTone("-5")).toBe("owe");
  expect(amountTone(0n)).toBe("settled");
  expect(amountTone("0")).toBe("settled");
});

test("text is the absolute formatted amount", () => {
  expect(amountText(123456n, "USD")).toBe("$1,234.56");
  expect(amountText("-500", "USD")).toBe("$5.00");
  expect(amountText(1500n, "JPY")).toBe("¥1,500");
});

test("text can be signed", () => {
  expect(amountText("-500", "USD", true)).toBe("-$5.00");
});

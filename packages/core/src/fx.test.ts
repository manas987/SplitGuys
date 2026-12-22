import { expect, test } from "bun:test";
import { combineTotals, convertMinor, groupTotalsLine, sumIn } from "./fx";
import { formatMoney } from "./money";

const rates = { USD: 1, INR: 85, JPY: 150, EUR: 0.9 };

test("convertMinor respects each currency's decimals and rounds to the nearest minor unit", () => {
  expect(convertMinor(100n, "USD", "INR", rates)).toBe(8500n); // $1.00 → ₹85.00
  expect(convertMinor(8500n, "INR", "USD", rates)).toBe(100n);
  expect(convertMinor(100n, "USD", "JPY", rates)).toBe(150n); // ¥ has no decimals
  expect(convertMinor(-1000n, "EUR", "USD", rates)).toBe(-1111n);
  expect(convertMinor(123n, "INR", "INR", {})).toBe(123n); // same currency never needs a rate
});

test("convertMinor returns null when a rate is missing", () => {
  expect(convertMinor(100n, "USD", "XYZ" as string, rates)).toBeNull();
});

test("sumIn adds mixed currencies into one, listing what it could not convert", () => {
  expect(sumIn([{ minor: "-8500", currency: "USD" }, { minor: "5983100", currency: "INR" }], "INR", rates))
    .toEqual({ minor: -722500n + 5983100n, missing: [], mixed: true });
  expect(sumIn([{ minor: "100", currency: "INR" }, { minor: "1", currency: "ABC" }], "INR", rates))
    .toEqual({ minor: 100n, missing: ["ABC"], mixed: true });
  expect(sumIn([{ minor: "100", currency: "INR" }], "INR", rates)).toEqual({ minor: 100n, missing: [], mixed: false });
});

test("combineTotals: several currencies → one row in `to`; null when a rate is missing or nothing to combine", () => {
  const t = (c: string, owed: string, owe: string) => ({ currencyCode: c, owedToMeMinor: owed, iOweMinor: owe, netMinor: String(BigInt(owed) - BigInt(owe)) });
  expect(combineTotals([t("USD", "0", "8500"), t("INR", "5983100", "0")], "INR", rates))
    .toEqual({ currencyCode: "INR", owedToMeMinor: "5983100", iOweMinor: "722500", netMinor: "5260600" });
  expect(combineTotals([t("INR", "100", "0")], "INR", rates)).toBeNull();
  expect(combineTotals([t("USD", "1", "0"), t("ABC", "1", "0")], "INR", rates)).toBeNull();
});

test("groupTotalsLine: exact for one currency, ≈ in the group currency for several, per-currency list without rates", () => {
  const usd = { currencyCode: "USD", spentMinor: "1500", myShareMinor: "300" };
  const eur = { currencyCode: "EUR", spentMinor: "1000", myShareMinor: "0" };
  const $ = (m: string, c = "USD") => formatMoney(m, c);
  expect(groupTotalsLine([], "USD")).toBeNull();
  expect(groupTotalsLine([usd], "INR")).toEqual({ spent: $("1500"), mine: $("300") });
  expect(groupTotalsLine([usd, eur], "USD", { USD: 1, EUR: 0.5 })).toEqual({ spent: `≈ ${$("3500")}`, mine: `≈ ${$("300")}` });
  expect(groupTotalsLine([usd, eur], "USD", { USD: 1 })).toEqual({ spent: `${$("1500")} + ${$("1000", "EUR")}`, mine: `${$("300")} + ${$("0", "EUR")}` });
  expect(groupTotalsLine([usd, eur], "USD")).toEqual({ spent: `${$("1500")} + ${$("1000", "EUR")}`, mine: `${$("300")} + ${$("0", "EUR")}` });
});

test("audit: a non-finite or non-positive rate converts to null instead of throwing", () => {
  expect(convertMinor(100n, "USD", "INR", { USD: 1e-320, INR: 85 })).toBeNull();
  expect(convertMinor(100n, "USD", "INR", { USD: -1, INR: 85 })).toBeNull();
  expect(convertMinor(100n, "USD", "INR", { USD: 1, INR: Number.NaN })).toBeNull();
});

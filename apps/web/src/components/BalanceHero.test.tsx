import { expect, test } from "bun:test";
import { renderToStaticMarkup as html } from "react-dom/server";
import { BalanceHero } from "./BalanceHero";

const t = (currencyCode: string, netMinor: string, iOweMinor: string, owedToMeMinor: string) => ({ currencyCode, netMinor, iOweMinor, owedToMeMinor });
const text = (s: string) => s.replace(/<[^>]+>/g, "");

test("one row per currency, default currency first, each labelled with its code and keeping its test id", () => {
  const out = html(<BalanceHero defaultCurrency="INR" totals={[t("USD", "-53272", "62772", "9500"), t("INR", "-385000", "385000", "0")]} />);
  expect(out.indexOf("dashboard-balance-INR")).toBeLessThan(out.indexOf("dashboard-balance-USD"));
  expect(out).toContain('data-testid="dashboard-balance-USD" data-minor="-53272"');
  expect(text(out)).toContain("USD");
  expect(text(out)).toContain("INR");
});

test("the net shows its own math when both sides are non-zero", () => {
  const out = text(html(<BalanceHero defaultCurrency="USD" totals={[t("USD", "-53272", "62772", "9500")]} />));
  expect(out).toContain("$532.72");
  expect(out).toMatch(/\$627\.72 you owe\s*−\s*\$95\.00 owed to you/);
});

test("one-sided balances don't repeat the same number, and never show $0.00 or a currency label for a single currency", () => {
  const out = text(html(<BalanceHero defaultCurrency="INR" totals={[t("INR", "-385000", "385000", "0")]} />));
  expect(out.match(/3,850\.00/g)).toHaveLength(1);
  expect(out).not.toContain("0.00 owed");
  expect(out).not.toContain("INR");
});

test("no summing across currencies, no duplicate owe/owed tiles", () => {
  const out = html(<BalanceHero defaultCurrency="INR" totals={[t("USD", "-750", "750", "0"), t("INR", "-20300", "60300", "40000")]} />);
  expect(text(out)).not.toContain("+");
  expect(text(out)).not.toContain("You are owed");
});

test("all settled is a single 'settled up' line", () => {
  expect(html(<BalanceHero defaultCurrency="USD" totals={[]} />)).toContain("settled up");
});

test("with rates, several currencies become one ≈ total in the default currency", () => {
  const out = text(html(<BalanceHero defaultCurrency="INR" rates={{ USD: 1, INR: 85 }} totals={[t("USD", "-8500", "8500", "0"), t("INR", "5983100", "0", "5983100")]} />));
  expect(out).toContain("≈");
  expect(out).toContain("₹52,606.00");
  expect(out).toContain("you are owed");
  expect(out).toContain("Converted from INR, USD at today’s rates");
  expect(out).not.toContain("$85.00");
});

import { expect, test } from "bun:test";
import { renderToStaticMarkup as html } from "react-dom/server";
import { BalanceHero } from "./BalanceHero";

const t = (currencyCode: string, netMinor: string, iOweMinor: string, owedToMeMinor: string) => ({ currencyCode, netMinor, iOweMinor, owedToMeMinor });

test("default currency is the display line; others sit in a smaller row, all keep their test ids", () => {
  const out = html(<BalanceHero defaultCurrency="INR" totals={[t("USD", "-750", "750", "0"), t("INR", "-20300", "60300", "40000")]} />);
  expect(out.indexOf("dashboard-balance-INR")).toBeLessThan(out.indexOf("dashboard-balance-USD"));
  expect(out).toContain('data-testid="dashboard-balance-USD" data-minor="-750"');
  expect(out.match(/text-\[48px\]/g)).toHaveLength(1);
});

test("other currencies are never shown as summed ('+'), and there's no decorative halftone", () => {
  const out = html(<BalanceHero defaultCurrency="INR" totals={[t("USD", "-750", "750", "0"), t("INR", "-20300", "60300", "40000")]} />);
  expect(out.replace(/<[^>]+>/g, "")).not.toContain("+");
  expect(out).not.toContain("halftone");
});

test("stat tiles omit zero currencies and show a dash when empty", () => {
  const out = html(<BalanceHero defaultCurrency="INR" totals={[t("INR", "-20300", "60300", "40000"), t("USD", "-750", "750", "0")]} />);
  expect(out).not.toContain("$0.00");
  const settled = html(<BalanceHero defaultCurrency="USD" totals={[t("USD", "-750", "750", "0")]} />);
  expect(settled).toContain("—");
});

test("all settled is a single 'settled up' line", () => {
  expect(html(<BalanceHero defaultCurrency="USD" totals={[]} />)).toContain("settled up");
});

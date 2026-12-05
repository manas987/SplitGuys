import { expect, test } from "bun:test";
import { renderToStaticMarkup as html } from "react-dom/server";
import { BalanceBadge, BalanceAmount } from "./BalanceBadge";
import { MoneyText } from "./MoneyText";

test("MoneyText formats minor units with currency, tabular figures", () => {
  const out = html(<MoneyText minor="123456" currency="USD" />);
  expect(out).toContain("$1,234.56");
  expect(out).toContain("tabular-nums");
  expect(html(<MoneyText minor="1500" currency="JPY" />)).toContain("¥1,500");
});

test("MoneyText can show absolute value", () => {
  expect(html(<MoneyText minor="-500" currency="USD" abs />)).toContain("$5.00");
  expect(html(<MoneyText minor="-500" currency="USD" />)).toContain("-$5.00");
});

test("BalanceBadge: number + words, never color alone", () => {
  const owed = html(<BalanceBadge balances={[{ currencyCode: "USD", amountMinor: "4210" }]} />);
  expect(owed).toContain("you are owed");
  expect(owed).toContain("$42.10");
  expect(owed).toContain('data-tone="owed"');
  expect(owed).toContain('data-minor="4210"');
  const owe = html(<BalanceBadge balances={[{ currencyCode: "USD", amountMinor: "-1800" }]} />);
  expect(owe).toContain("you owe");
  expect(owe).toContain("$18.00");
  expect(owe).not.toContain("-$");
  expect(html(<BalanceBadge balances={[]} />)).toContain("settled up");
});

test("BalanceBadge keeps currencies separate", () => {
  const out = html(
    <BalanceBadge balances={[{ currencyCode: "INR", amountMinor: "360000" }, { currencyCode: "USD", amountMinor: "-4500" }]} />,
  );
  expect(out).toContain("₹3,600.00");
  expect(out).toContain("$45.00");
});

test("BalanceBadge drops zero balances", () => {
  expect(html(<BalanceBadge balances={[{ currencyCode: "USD", amountMinor: "0" }]} />)).toContain("settled up");
});

test("BalanceAmount: micro label over amount for list trailing stacks", () => {
  const out = html(<BalanceAmount balances={[{ currencyCode: "USD", amountMinor: "-1500" }]} />);
  expect(out).toContain("you owe");
  expect(out).toContain("$15.00");
  expect(html(<BalanceAmount balances={[]} />)).toContain("settled up");
});

test("BalanceBadge joins same-direction currencies into one pill (audit #31)", () => {
  const out = html(<BalanceBadge balances={[{ currencyCode: "INR", amountMinor: "-60300" }, { currencyCode: "USD", amountMinor: "-750" }]} />);
  expect(out.match(/you owe/g)).toHaveLength(1);
  expect(out).toContain("₹603.00");
  expect(out).toContain(" · ");
  expect(out).toContain("$7.50");
  expect(out).toContain('data-minor="-750"');
});

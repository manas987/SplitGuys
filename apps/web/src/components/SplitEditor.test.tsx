import { expect, test } from "bun:test";
import { renderToStaticMarkup as html } from "react-dom/server";
import { type ExpenseForm, newForm } from "@repo/core";
import { SplitEditor } from "./SplitEditor";

const members = [
  { id: "a", name: "Alice", email: "", status: "active" as const },
  { id: "b", name: "Bob", email: "", status: "active" as const },
  { id: "c", name: "Carol", email: "", status: "active" as const },
];
const form = (over: Partial<ExpenseForm> = {}): ExpenseForm => ({
  ...newForm({ me: "a", people: ["a", "b", "c"], currencyCode: "USD", groupId: null, date: "2026-12-11" }),
  description: "Dinner", amount: "10.00", ...over,
});
const noop = () => {};

test("segmented control lists all five modes with test ids", () => {
  const out = html(<SplitEditor form={form()} members={members} onChange={noop} />);
  for (const m of ["equal", "exact", "percent", "shares", "adjustment"]) expect(out).toContain(`data-testid="split-mode-${m}"`);
});

test("equal: live per-person preview from computeShares", () => {
  const out = html(<SplitEditor form={form()} members={members} onChange={noop} />);
  expect(out).toContain("$3.34");
  expect((out.match(/\$3\.33/g) ?? []).length).toBe(2);
  expect(out).toContain('data-testid="split-include-b"');
});

test("exact: shows amount left to assign", () => {
  const out = html(<SplitEditor form={form({ splitType: "exact", values: { a: "4" } })} members={members} onChange={noop} />);
  expect(out).toContain("$6.00 left");
  expect(out).toContain('data-testid="split-remaining"');
  expect(out).toContain('data-testid="split-value-a"');
});

test("percent over 100 shows over-assigned", () => {
  const out = html(<SplitEditor form={form({ splitType: "percent", values: { a: "60", b: "50" } })} members={members} onChange={noop} />);
  expect(out).toContain("10% over");
});

test("balanced split reads as balanced; invalid split shows its error", () => {
  expect(html(<SplitEditor form={form({ splitType: "exact", values: { a: "4", b: "3", c: "3" } })} members={members} onChange={noop} />)).toContain("All assigned");
  expect(html(<SplitEditor form={form({ splitType: "shares", values: { a: "0", b: "0", c: "0" } })} members={members} onChange={noop} />)).toContain("Give someone at least one share");
});

import { expect, test } from "bun:test";
import { renderToStaticMarkup as html } from "react-dom/server";
import type { Expense } from "@repo/validator/responses";
import { ExpenseRow } from "./ExpenseRow";

const users = [
  { id: "me", name: "Alice", email: "", status: "active" as const },
  { id: "b", name: "Bob", email: "", status: "active" as const },
];
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const expense = (over: Partial<Expense> = {}): Expense => ({
  id: "e1", groupId: "g", description: "Dinner", details: null, category: "dining_out", amountMinor: "9000",
  currencyCode: "USD", date: "2026-12-04", isPayment: false, splitType: "equal", splitInput: null,
  shares: [{ userId: "me", paidMinor: "9000", owedMinor: "4500" }, { userId: "b", paidMinor: "0", owedMinor: "4500" }],
  users, receipt: null, commentsCount: 0, myNetMinor: "4500", createdBy: "me", updatedBy: "me",
  createdAt: "", updatedAt: "", deletedAt: null, deletedBy: null, ...over,
});

test("expense row: date block, description, who paid, what I lent", () => {
  const out = html(<ExpenseRow expense={expense()} meId="me" />);
  expect(out).toContain("DEC");
  expect(out).toContain(">4<");
  expect(out).toContain("Dinner");
  expect(text(out)).toContain("You paid $90.00");
  expect(out).toContain("you lent");
  expect(out).toContain("$45.00");
  expect(out).toContain('data-testid="expense-row-Dinner"');
});

test("borrowed / not involved", () => {
  const borrowed = html(<ExpenseRow expense={expense({ myNetMinor: "-4500", shares: [{ userId: "b", paidMinor: "9000", owedMinor: "4500" }, { userId: "me", paidMinor: "0", owedMinor: "4500" }] })} meId="me" />);
  expect(text(borrowed)).toContain("Bob paid $90.00");
  expect(borrowed).toContain("you borrowed");
  const none = html(<ExpenseRow expense={expense({ myNetMinor: "0", shares: [] })} meId="x" />);
  expect(none).toContain("not involved");
});

test("multi-payer meta and payment rows", () => {
  const multi = html(<ExpenseRow expense={expense({ shares: [{ userId: "me", paidMinor: "5000", owedMinor: "4500" }, { userId: "b", paidMinor: "4000", owedMinor: "4500" }] })} meId="me" />);
  expect(text(multi)).toContain("2 people paid $90.00");
  const pay = html(<ExpenseRow expense={expense({ isPayment: true, splitType: "payment", description: "Payment", shares: [{ userId: "b", paidMinor: "4000", owedMinor: "0" }, { userId: "me", paidMinor: "0", owedMinor: "4000" }], amountMinor: "4000" })} meId="me" />);
  expect(text(pay)).toContain("Bob paid you $40.00"); // same words as mobile
});

test("a payment I made or received is 'settled' in grey, never lent/borrowed", () => {
  const pay = html(<ExpenseRow expense={expense({ isPayment: true, splitType: "payment", description: "Payment", myNetMinor: "4000", shares: [{ userId: "me", paidMinor: "4000", owedMinor: "0" }, { userId: "b", paidMinor: "0", owedMinor: "4000" }], amountMinor: "4000" })} meId="me" />);
  expect(text(pay)).toContain("settled");
  expect(text(pay)).toContain("$40.00");
  expect(text(pay)).not.toMatch(/you lent|you borrowed/);
  expect(pay).not.toMatch(/text-owed|text-owe\b/);
});

test("meta is one truncating run and can name the group outside group pages", () => {
  const out = html(<ExpenseRow expense={expense()} meId="me" groupName="Goa Trip" />);
  expect(out).toMatch(/<span class="line-clamp-2[^"]*">You paid <span class="tabular-nums">\$90\.00<\/span>/);
  expect(text(out)).toContain("· Goa Trip");
});

test("deleted expenses are flagged", () => {
  expect(html(<ExpenseRow expense={expense({ deletedAt: "2026-12-05T00:00:00Z" })} meId="me" />)).toContain('data-deleted="true"');
});

test("groupByMonth keeps order and buckets by YYYY-MM", async () => {
  const { groupByMonth } = await import("./ExpenseList");
  const g = groupByMonth([expense({ id: "1", date: "2026-12-04" }), expense({ id: "2", date: "2026-12-01" }), expense({ id: "3", date: "2026-11-30" })]);
  expect(g.map(([m, xs]) => [m, xs.map((x) => x.id)])).toEqual([["2026-12", ["1", "2"]], ["2026-11", ["3"]]]);
});

test("an expense I'm in but owe nothing on (e.g. paid my own share) reads 'you are even' wording, not 'settled'", () => {
  const own = html(<ExpenseRow expense={expense({ myNetMinor: "0", shares: [{ userId: "me", paidMinor: "9000", owedMinor: "9000" }] })} meId="me" />);
  expect(text(own)).toContain("you’re even");
  expect(text(own)).not.toContain("settled");
});

test("a row not on the server yet looks normal plus a 'Saving' mark; a rejected one says so", () => {
  expect(text(html(<ExpenseRow expense={expense()} meId="u1" saving />))).toContain("Saving");
  expect(text(html(<ExpenseRow expense={expense()} meId="u1" failed="Nope" />))).toMatch(/Couldn.*t save/);
  expect(text(html(<ExpenseRow expense={expense()} meId="u1" />))).not.toContain("Saving");
});

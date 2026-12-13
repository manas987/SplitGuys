import { expect, test } from "bun:test";
import type { Expense } from "@repo/api-client";
import { expenseMeta, myNetWords } from "./expenseText";

const users = [{ id: "me", name: "Me Self" }, { id: "b", name: "Ben" }, { id: "c", name: "Cy" }];
const e = (shares: [string, string, string][], over: Partial<Expense> = {}) =>
  ({ amountMinor: "3000", currencyCode: "USD", isPayment: false, users,
    shares: shares.map(([userId, paidMinor, owedMinor]) => ({ userId, paidMinor, owedMinor })), ...over }) as Expense;

test("expenseMeta names the payer(s)", () => {
  expect(expenseMeta(e([["me", "3000", "1000"], ["b", "0", "2000"]]), "me")).toBe("You paid $30.00");
  expect(expenseMeta(e([["b", "3000", "1000"], ["me", "0", "2000"]]), "me")).toBe("Ben paid $30.00");
  expect(expenseMeta(e([["b", "1000", "0"], ["c", "2000", "3000"]]), "me")).toBe("2 people paid $30.00");
  expect(expenseMeta(e([["b", "3000", "0"], ["me", "0", "3000"]], { isPayment: true }), "me")).toBe("Ben paid you $30.00");
  expect(expenseMeta(e([["me", "3000", "0"], ["c", "0", "3000"]], { isPayment: true }), "me")).toBe("You paid Cy $30.00");
});

test("myNetWords", () => {
  expect(myNetWords({ myNetMinor: "2000", currencyCode: "USD" } as Expense)).toEqual({ label: "you lent", minor: "2000" });
  expect(myNetWords({ myNetMinor: "-500", currencyCode: "USD" } as Expense)).toEqual({ label: "you borrowed", minor: "-500" });
  expect(myNetWords({ myNetMinor: "0", currencyCode: "USD" } as Expense)).toEqual({ label: "not involved", minor: "0" });
  expect(myNetWords({ myNetMinor: "2000", isPayment: true } as Expense)).toEqual({ label: "settled", minor: "2000" });
});

import { describe, expect, test } from "bun:test";
import { checkTotals, parseSplitwiseCsv, swCategory, swShares } from "./splitwiseCsv";

// Same shape as a real Splitwise "Export as spreadsheet" file (made-up people and amounts).
const CSV = `﻿Date,Description,Category,Cost,Currency,Asha Rao,Ben Ali,Chen Wu\r
\r
2026-09-12,Groceries run,Groceries,300.00,INR,-100.00,200.00,-100.00\r
2026-09-13,"Milk, bread and eggs",Groceries,90.00,INR,60.00,-30.00,-30.00\r
2026-09-14,Ben paid Asha,Payment,50.00,INR,-50.00,50.00,0.00\r
2026-09-15,Two payers,Dining out,100.00,INR,30.00,20.00,-50.00\r
2026-09-16,Nothing owed,General,10.00,INR,0.00,0.00,0.00\r
2026-09-17,Broken row,General,10.00,INR,5.00,0.00,0.00\r
2026-09-18,Show,Entertainment - Other,12.00,USD,6.00,-6.00,0.00\r
\r
2026-12-13,Total balance, , ,INR,-60.00,240.00,-180.00\r
2026-12-13,Total balance, , ,USD,6.00,-6.00,0.00\r
`;
const file = parseSplitwiseCsv(CSV);
const row = (d: string) => file.rows.find((r) => r.description === d)!;

describe("parseSplitwiseCsv", () => {
  test("people come from the header; BOM, CRLF, blank lines and quoted commas are handled", () => {
    expect(file.people).toEqual(["Asha Rao", "Ben Ali", "Chen Wu"]);
    expect(row("Milk, bread and eggs").nets).toEqual([6000n, -3000n, -3000n]);
    expect(file.rows.map((r) => r.description)).toEqual(["Groceries run", "Milk, bread and eggs", "Ben paid Asha", "Two payers", "Show"]);
  });

  test("rows where nobody owes anything, or that don't net to zero, are skipped with a reason", () => {
    expect(file.skipped.map((s) => [s.line, s.reason])).toEqual([
      [7, "Nobody owes anything"],
      [8, "Amounts don't add up"],
    ]);
  });

  test("cost, currency, date, category and payment flag", () => {
    expect(row("Groceries run")).toMatchObject({ date: "2026-09-12", costMinor: 30000n, currencyCode: "INR", category: "groceries", payment: false });
    expect(row("Ben paid Asha").payment).toBe(true);
    expect(row("Show")).toMatchObject({ currencyCode: "USD", category: "entertainment_other" });
  });

  test("the Total balance rows are read per currency, and the imported rows add up to them", () => {
    expect(file.totals.get("INR")).toEqual([-6000n, 24000n, -18000n]);
    expect(checkTotals(file)).toEqual([]);
  });

  test("a file that isn't a Splitwise export is rejected", () => {
    expect(() => parseSplitwiseCsv("name,email\nA,a@b.c\n")).toThrow(/Splitwise/);
  });
});

describe("swCategory", () => {
  test("Splitwise category names map to ours; unknown falls back to general", () => {
    expect(swCategory("Dining out")).toBe("dining_out");
    expect(swCategory("TV/Phone/Internet")).toBe("tv_phone_internet");
    expect(swCategory("Food and drink - Other")).toBe("food_other");
    expect(swCategory("Something new")).toBe("general");
  });
});

describe("swShares", () => {
  const ids = ["a", "b", "c"];
  test("one payer: they paid the full cost; everyone's share is exact and balances match the file", () => {
    const s = swShares(row("Groceries run"), ids);
    expect(s.payment).toBe(false);
    expect(s.amountMinor).toBe(30000n);
    expect(s.shares).toEqual([
      { userId: "a", paidMinor: 0n, owedMinor: 10000n },
      { userId: "b", paidMinor: 30000n, owedMinor: 10000n },
      { userId: "c", paidMinor: 0n, owedMinor: 10000n },
    ]);
  });

  test("several payers: amounts can't be told apart, so the net amounts are kept (balances still exact)", () => {
    const s = swShares(row("Two payers"), ids);
    expect(s.amountMinor).toBe(5000n);
    expect(s.shares).toEqual([
      { userId: "a", paidMinor: 3000n, owedMinor: 0n },
      { userId: "b", paidMinor: 2000n, owedMinor: 0n },
      { userId: "c", paidMinor: 0n, owedMinor: 5000n },
    ]);
  });

  test("payment rows become a payment from the payer to the receiver", () => {
    const s = swShares(row("Ben paid Asha"), ids);
    expect(s.payment).toBe(true);
    expect(s.amountMinor).toBe(5000n);
    expect(s.shares).toEqual([
      { userId: "b", paidMinor: 5000n, owedMinor: 0n },
      { userId: "a", paidMinor: 0n, owedMinor: 5000n },
    ]);
  });
});

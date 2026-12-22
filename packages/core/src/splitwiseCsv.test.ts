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

  test("B-17: JPY with .00, impossible dates skipped (not fatal), real line numbers, emoji-safe trim", () => {
    const f = parseSplitwiseCsv(`Date,Description,Category,Cost,Currency,A,B
2026-01-02,Sushi,General,1000.00,JPY,500.00,-500.00
2024-02-30,Ghost day,General,10.00,USD,5.00,-5.00
2026-01-03,"two
line note",General,10.00,USD,5.00,-5.00
2026-01-04,Broken,General,10.00,USD,5.00,0.00
2026-01-05,${"x".repeat(139)}😀😀,General,10.00,USD,5.00,-5.00
2026-01-06,Yen half,General,10.50,JPY,5.25,-5.25
`);
    expect(f.rows[0]).toMatchObject({ description: "Sushi", costMinor: 1000n, nets: [500n, -500n] });
    expect(f.skipped).toEqual([
      { line: 3, reason: "Missing date or cost" },
      { line: 6, reason: "Amounts don't add up" },
      { line: 8, reason: "Unreadable amount" },
    ]);
    expect(f.rows.map((r) => r.line)).toEqual([2, 4, 7]);
    expect(f.rows[2]!.description).toBe(`${"x".repeat(139)}😀`);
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

test("audit: invalid month/day, huge amounts are skipped per row; an unclosed quote is an error", () => {
  const f = parseSplitwiseCsv(`Date,Description,Category,Cost,Currency,A,B
2024-13-01,Bad month,General,10.00,USD,5.00,-5.00
2024-01-00,Bad day,General,10.00,USD,5.00,-5.00
2026-01-02,Huge,General,99999999999999.00,USD,5.00,-5.00
2026-01-03,Huge net,General,10.00,USD,99999999999999.00,-99999999999999.00
2026-01-04,Fine,General,10.00,USD,5.00,-5.00
`);
  expect(f.rows.map((r) => r.description)).toEqual(["Fine"]);
  expect(f.skipped).toEqual([
    { line: 2, reason: "Missing date or cost" },
    { line: 3, reason: "Missing date or cost" },
    { line: 4, reason: "Amount too large" },
    { line: 5, reason: "Amount too large" },
  ]);
  expect(() => parseSplitwiseCsv(`Date,Description,Category,Cost,Currency,A,B
2026-01-04,"Oops,General,10.00,USD,5.00,-5.00
2026-01-05,Lost,General,10.00,USD,5.00,-5.00
`)).toThrow("line 2");
});

describe("hunt: hostile or odd files", () => {
  const head = "Date,Description,Category,Cost,Currency,A,B\n";
  test("more than MAX_PEOPLE person columns is refused before any row is read", () => {
    const wide = "Date,Description,Category,Cost,Currency," + Array.from({ length: 201 }, (_, i) => `P${i}`).join(",") + "\n";
    expect(() => parseSplitwiseCsv(wide)).toThrow(/at most 200 people/);
  });
  test("a huge numeric cell is unreadable, not slow", () => {
    const t = performance.now();
    const f = parseSplitwiseCsv(head + `2026-01-01,X,General,10.00,USD,5.${"0".repeat(50_000)}1,-5.00\n`);
    expect(f.skipped[0]?.reason).toBe("Unreadable amount");
    expect(performance.now() - t).toBeLessThan(200);
  });
  test("a real expense described 'Total balance' is kept; only the dateless totals row is a total", () => {
    const f = parseSplitwiseCsv(head + "2026-01-01,Total balance,General,10.00,USD,5.00,-5.00\n,Total balance, , ,USD,5.00,-5.00\n");
    expect(f.rows.length).toBe(1);
    expect(f.totals.get("USD")).toEqual([500n, -500n]);
  });
  test("dates before 1900 are skipped", () => {
    expect(parseSplitwiseCsv(head + "0000-01-01,X,General,10.00,USD,5.00,-5.00\n").skipped[0]?.reason).toBe("Missing date or cost");
  });
  test("skippedMoney: rows in an unsupported currency carry money the import drops", () => {
    const f = parseSplitwiseCsv(head + "2026-01-01,X,General,10.00,XYZ,5.00,-5.00\n");
    expect(f.droppedMoney).toBe(true);
  });
});

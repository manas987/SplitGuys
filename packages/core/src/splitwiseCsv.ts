// Splitwise "Export as spreadsheet" CSV → rows we can import. The file has one column per person
// holding that person's NET for the row (paid − owed), so who paid what is rebuilt from the nets:
// one payer (the common case) is exact; several payers keep the nets, which keeps balances exact.
import { CATEGORIES } from "./categories";
import { MAX_AMOUNT_MINOR, MAX_PEOPLE } from "./errors";
import { getCurrency, isCurrency } from "./currencies";
import { paymentShares } from "./splits";
import type { Minor, Share } from "./types";

export type SwRow = {
  line: number;
  date: string;
  description: string;
  category: string;
  payment: boolean;
  currencyCode: string;
  costMinor: Minor;
  /** Net per person, index-aligned with `people`. Sums to zero. */
  nets: Minor[];
};
export type SwFile = {
  people: string[];
  rows: SwRow[];
  skipped: { line: number; reason: string }[];
  /** Splitwise's own "Total balance" row per currency (index-aligned with `people`). */
  totals: Map<string, Minor[]>;
  /** A skipped row carried money (e.g. an unsupported currency), so balances can't match Splitwise. */
  droppedMoney: boolean;
};

const HEADER = ["date", "description", "category", "cost", "currency"];

/** RFC 4180: quoted fields, "" escapes, commas/newlines inside quotes, CRLF. Each row keeps the file line it starts on. */
function csvRows(text: string): { cells: string[]; line: number }[] {
  const out: { cells: string[]; line: number }[] = [];
  let row: string[] = [];
  let f = "";
  let q = false;
  let line = 1;
  let start = 1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const nl = ch === "\n" || (ch === "\r" && text[i + 1] !== "\n");
    if (q) {
      if (ch === '"' && text[i + 1] === '"') (f += '"'), i++;
      else if (ch === '"') q = false;
      else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") row.push(f), (f = "");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(f), out.push({ cells: row, line: start }), (row = []), (f = "");
      line++;
      start = line;
      continue;
    } else f += ch;
    if (nl) line++; // a newline inside a quoted cell
  }
  if (q) throw new Error(`This file has an unclosed quote starting on line ${start}.`);
  if (f || row.length) row.push(f), out.push({ cells: row, line: start });
  return out;
}

/** Real calendar date in YYYY-MM-DD (2024-02-30 is not). */
const isDate = (d: string) => {
  const t = new Date(`${d}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= "1900" && !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d);
};
const tooLarge = (m: Minor) => m > MAX_AMOUNT_MINOR || m < -MAX_AMOUNT_MINOR;

/** "-81.50" → -8150n for the currency's decimals; null if not a plain decimal. */
function signedMinor(s: string, code: string): Minor | null {
  if (s.length > 40) return null; // no real amount is this long; also keeps the regexes below linear
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(s.trim());
  const { decimals } = getCurrency(code);
  const frac = (m?.[3] ?? "").replace(/0+$/, ""); // "1000.00" is fine for JPY; "10.50" isn't
  if (!m || frac.length > decimals) return null;
  const v = BigInt(m[2]! + frac.padEnd(decimals, "0"));
  return m[1] ? -v : v;
}

/** Splitwise category name → our category id ("Food and drink - Other" → food_other). */
export function swCategory(name: string): string {
  const n = name.trim().toLowerCase();
  const exact = CATEGORIES.find((c) => c.label.toLowerCase() === n && c.label !== "Other");
  if (exact) return exact.id;
  const other = CATEGORIES.find((c) => c.label === "Other" && `${c.group.toLowerCase()} - other` === n);
  return other?.id ?? "general";
}

export function parseSplitwiseCsv(text: string): SwFile {
  const lines = csvRows(text.replace(/^﻿/, ""));
  const head = lines[0]?.cells.map((h) => h.trim()) ?? [];
  if (HEADER.some((h, i) => head[i]?.toLowerCase() !== h) || head.length < 7)
    throw new Error("This doesn't look like a Splitwise export (expected Date, Description, Category, Cost, Currency, then people).");
  const people = head.slice(5);
  // Before any row: work is rows × people, and the import can't take more people than this anyway.
  if (people.length > MAX_PEOPLE) throw new Error(`This file has ${people.length} people; an import takes at most ${MAX_PEOPLE} people.`);
  const file: SwFile = { people, rows: [], skipped: [], totals: new Map(), droppedMoney: false };
  lines.slice(1).forEach(({ cells, line }) => {
    if (cells.every((c) => !c.trim())) return;
    const [date = "", description = "", category = "", cost = "", currency = ""] = cells.map((c) => c.trim());
    const skip = (reason: string) => {
      if (cells.slice(5).some((c) => /[1-9]/.test(c))) file.droppedMoney = true;
      file.skipped.push({ line, reason });
    };
    const code = currency.toUpperCase();
    if (!isCurrency(code)) return void skip(`Unsupported currency ${currency || "(none)"}`);
    const nets = people.map((_, p) => signedMinor(cells[5 + p] || "0", code));
    if (nets.some((n) => n === null)) return void skip("Unreadable amount");
    const ns = nets as Minor[];
    // Splitwise's totals row has no cost; a real expense can be described "Total balance".
    if (description === "Total balance" && !cost) return void file.totals.set(code, ns);
    const costMinor = signedMinor(cost, code);
    if (!isDate(date) || costMinor === null || costMinor <= 0n)
      return void skip("Missing date or cost");
    if (tooLarge(costMinor) || ns.some(tooLarge)) return void skip("Amount too large");
    if (ns.every((n) => n === 0n)) return void skip("Nobody owes anything");
    if (ns.reduce((s, n) => s + n, 0n) !== 0n) return void skip("Amounts don't add up");
    const payment = category.toLowerCase() === "payment";
    file.rows.push({
      line, date, costMinor, nets: ns, currencyCode: code, payment,
      description: Array.from(description || "Expense").slice(0, 140).join(""), // never split an emoji
      category: payment ? "general" : swCategory(category),
    });
  });
  return file;
}

/** Imported rows summed per person vs Splitwise's Total balance rows. Empty = everything matches. */
export function checkTotals(f: SwFile): { currencyCode: string; person: string; expected: Minor; got: Minor }[] {
  const got = new Map<string, Minor[]>();
  for (const r of f.rows) {
    const t = got.get(r.currencyCode) ?? f.people.map(() => 0n);
    r.nets.forEach((n, i) => (t[i]! += n));
    got.set(r.currencyCode, t);
  }
  const out: ReturnType<typeof checkTotals> = [];
  for (const [code, expected] of f.totals)
    expected.forEach((e, i) => {
      const g = got.get(code)?.[i] ?? 0n;
      if (g !== e) out.push({ currencyCode: code, person: f.people[i]!, expected: e, got: g });
    });
  return out;
}

/** Shares for one row, given the user id for each person column (index-aligned). */
export function swShares(r: SwRow, ids: string[]): { payment: boolean; amountMinor: Minor; shares: Share[] } {
  const pos = r.nets.flatMap((n, i) => (n > 0n ? [i] : []));
  const neg = r.nets.flatMap((n, i) => (n < 0n ? [i] : []));
  if (r.payment && pos.length === 1 && neg.length === 1)
    return { payment: true, amountMinor: r.nets[pos[0]!]!, shares: paymentShares(ids[pos[0]!]!, ids[neg[0]!]!, r.nets[pos[0]!]!) };
  const p = pos[0]!;
  if (pos.length === 1 && r.costMinor >= r.nets[p]!)
    return {
      payment: false,
      amountMinor: r.costMinor,
      shares: r.nets.flatMap((n, i) =>
        i === p ? [{ userId: ids[i]!, paidMinor: r.costMinor, owedMinor: r.costMinor - n }]
        : n < 0n ? [{ userId: ids[i]!, paidMinor: 0n, owedMinor: -n }] : []),
    };
  return {
    payment: false,
    amountMinor: pos.reduce((s, i) => s + r.nets[i]!, 0n),
    shares: r.nets.flatMap((n, i) => (n === 0n ? [] : [{ userId: ids[i]!, paidMinor: n > 0n ? n : 0n, owedMinor: n < 0n ? -n : 0n }])),
  };
}

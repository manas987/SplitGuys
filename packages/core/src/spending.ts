// Spending analytics: my share of expenses, filtered and folded into one currency (≈ when converted).
import { convertMinor, type Rates } from "./fx";
import type { Minor } from "./types";

export type SpendRow = { id: string; date: string; description: string; category: string; groupId: string | null; groupName: string | null; currencyCode: string; minor: string };
/** groupIds: null means "non-group expenses". Omitted/empty = no filter. Dates are inclusive YYYY-MM-DD. */
export type SpendFilter = { from?: string; to?: string; groupIds?: (string | null)[]; categories?: string[] };
export type Period = "month" | "lastMonth" | "3months" | "year" | "all";

const pad = (n: number) => String(n).padStart(2, "0");
const ym = (y: number, m: number) => { const d = new Date(Date.UTC(y, m, 1)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; };
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

export function periodRange(p: Period, today: string): { from?: string; to?: string } {
  const [y, m] = today.split("-").map(Number) as [number, number];
  const span = (start: number, end: number) => {
    const e = new Date(Date.UTC(y, m - 1 + end, 1));
    return { from: `${ym(y, m - 1 + start)}-01`, to: `${ym(y, m - 1 + end)}-${pad(lastDay(e.getUTCFullYear(), e.getUTCMonth()))}` };
  };
  return p === "month" ? span(0, 0) : p === "lastMonth" ? span(-1, -1) : p === "3months" ? span(-2, 0) : p === "year" ? { from: `${y}-01-01`, to: `${y}-12-31` } : {};
}

/** Period chips, in order, with their labels (web and mobile). */
export const PERIOD_LABELS: [Period, string][] = [["month", "This month"], ["lastMonth", "Last month"], ["3months", "3 months"], ["year", "This year"], ["all", "All time"]];
/** The group picker's "Non-group" choice. */
export const NON_GROUP = "__nogroup__";
/** The filter for the UI's period / group ("" = all, NON_GROUP) / category ("" = all) choices. */
export const spendingFilter = (period: Period, group: string, category: string, today: string): SpendFilter => ({
  ...periodRange(period, today),
  groupIds: group ? [group === NON_GROUP ? null : group] : undefined,
  categories: category ? [category] : undefined,
});

const desc = <T extends { minor: Minor }>(a: T, b: T) => (b.minor > a.minor ? 1 : b.minor < a.minor ? -1 : 0);

export function summarizeSpending(rows: SpendRow[], f: SpendFilter, to: string, rates: Rates) {
  const cats = new Map<string, Minor>(), groups = new Map<string | null, { name: string | null; minor: Minor }>(), months = new Map<string, Minor>();
  const top: (SpendRow & { converted: Minor })[] = [];
  const missing = new Set<string>();
  let total = 0n, converted = false;
  for (const r of rows) {
    if ((f.from && r.date < f.from) || (f.to && r.date > f.to)) continue;
    if (f.groupIds?.length && !f.groupIds.includes(r.groupId)) continue;
    if (f.categories?.length && !f.categories.includes(r.category)) continue;
    const v = convertMinor(BigInt(r.minor), r.currencyCode, to, rates);
    if (v === null) { missing.add(r.currencyCode); continue; }
    total += v;
    if (r.currencyCode !== to) converted = true; // "≈" only when something shown was actually converted
    cats.set(r.category, (cats.get(r.category) ?? 0n) + v);
    const g = groups.get(r.groupId) ?? { name: r.groupName, minor: 0n };
    groups.set(r.groupId, { ...g, minor: g.minor + v });
    months.set(r.date.slice(0, 7), (months.get(r.date.slice(0, 7)) ?? 0n) + v);
    top.push({ ...r, converted: v });
  }
  // Every month between the first and last one, so gaps show as empty bars.
  const keys = [...months.keys()].sort();
  const byMonth: { month: string; minor: Minor }[] = [];
  if (keys.length) {
    let [y, m] = keys[0]!.split("-").map(Number) as [number, number];
    for (let k = ym(y, m - 1); k <= keys.at(-1)!; k = ym(y, m++)) byMonth.push({ month: k, minor: months.get(k) ?? 0n });
  }
  return {
    total, count: top.length, missing: [...missing], converted,
    byCategory: [...cats].map(([category, minor]) => ({ category, minor })).sort(desc),
    byGroup: [...groups].map(([groupId, g]) => ({ groupId, name: g.name, minor: g.minor })).sort(desc),
    byMonth,
    top: top.map(({ converted, ...t }) => ({ ...t, originalMinor: t.minor, minor: converted })).sort(desc).slice(0, 5),
  };
}

/** The last `n` months up to this month: a future-dated expense would otherwise push real months off the chart (hunt #87). */
export function chartMonths<M extends { month: string }>(byMonth: M[], today: string, n: number): M[] {
  const past = byMonth.filter((m) => m.month <= today.slice(0, 7));
  return (past.length ? past : byMonth).slice(-n);
}

/** At most `n` rows (list already sorted): past that, the last row is the sum of the rest, "Everything else" (hunt #87). */
export function topWithRest<T extends { minor: Minor }>(list: T[], n: number): { shown: T[]; rest: Minor } {
  if (list.length <= n) return { shown: list, rest: 0n };
  return { shown: list.slice(0, n - 1), rest: list.slice(n - 1).reduce((a, t) => a + t.minor, 0n) };
}

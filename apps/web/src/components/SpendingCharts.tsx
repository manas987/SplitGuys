"use client";
// Single-hue charts for Spending: ranked horizontal bars (categories, groups) and a monthly column chart.
// One series each, so no legend; names and values are text in text colours, the bar only shows size.
import { chartMonths, formatMoney, monthLabel, MONTHS, todayIso } from "@repo/core";
import { useState, type ReactNode } from "react";
import { cn } from "../lib/cn";

const pct = (v: bigint, max: bigint) => (max > 0n ? Math.max(2, Number((v * 1000n) / max) / 10) : 0);

export function RankedBars({ items, currency, total, testId }: {
  items: { key: string; label: ReactNode; minor: bigint }[]; currency: string; total: bigint; testId: string;
}) {
  const max = items[0]?.minor ?? 0n;
  return (
    <ul data-testid={testId} className="space-y-3.5">
      {items.map((i) => (
        <li key={i.key} className="group">
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[14px]">
            <span className="flex min-w-0 items-center gap-2 truncate font-medium">{typeof i.label === "string" ? <span className="truncate">{i.label}</span> : i.label}</span>
            <span className="shrink-0 tabular-nums">
              <b className="font-semibold">{formatMoney(i.minor, currency)}</b>
              <span className="ml-2 text-[12px] text-muted">{total > 0n ? Math.round(Number((i.minor * 1000n) / total) / 10) : 0}%</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-bg-subtle">
            <div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out group-hover:opacity-80" style={{ width: `${pct(i.minor, max)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const monthName = (ym: string, long = false) => (long ? monthLabel(ym) : MONTHS[Number(ym.slice(5, 7)) - 1]!);

/** Columns per month, last 12 shown. Hover/focus a column for its value; the busiest month is labelled. */
export function MonthBars({ months, currency }: { months: { month: string; minor: bigint }[]; currency: string }) {
  const shown = chartMonths(months, todayIso(), 12);
  const max = shown.reduce((m, x) => (x.minor > m ? x.minor : m), 0n);
  const [hover, setHover] = useState<number | null>(null);
  const at = hover ?? shown.findIndex((x) => x.minor === max);
  const sel = shown[at];
  return (
    <div data-testid="spending-months">
      <p className="mb-4 h-5 text-[13px] text-muted" aria-live="polite">
        {sel && <><b className="font-semibold text-text">{formatMoney(sel.minor, currency)}</b> in {monthName(sel.month, true)}{hover === null && shown.length > 1 ? " · busiest" : ""}</>}
      </p>
      <div className="flex h-40 items-end gap-1.5" onMouseLeave={() => setHover(null)}>
        {shown.map((m, i) => (
          <button key={m.month} type="button" aria-label={`${monthName(m.month, true)}: ${formatMoney(m.minor, currency)}`}
            onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
            className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2 outline-none">
            <span className={cn("w-full max-w-10 rounded-t-[4px] transition-[height,opacity] duration-500 ease-out", m.minor > 0n ? "bg-accent" : "bg-border",
              hover !== null && hover !== i && "opacity-40", "group-focus-visible:ring-2 group-focus-visible:ring-accent group-focus-visible:ring-offset-2")}
              style={{ height: m.minor > 0n ? `${pct(m.minor, max)}%` : "2px" }} />
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 border-t border-border pt-2">
        {shown.map((m) => <span key={m.month} className="min-w-0 flex-1 truncate text-center text-[11px] text-muted">{monthName(m.month)}</span>)}
      </div>
    </div>
  );
}

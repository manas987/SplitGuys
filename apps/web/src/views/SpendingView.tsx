"use client";
// My spending: my share of every expense, filtered by period / group / category, in my default currency (≈ when converted).
import { useFx, useMe, useSpending } from "@repo/api-client/react";
import { CATEGORIES, categoryLabel, dayLabel, formatMoney, NON_GROUP, type Period, PERIOD_LABELS, ratesLabel, spendingFilter, summarizeSpending, todayIso, topWithRest } from "@repo/core";
import { useMemo, useState } from "react";
import { CategoryTile } from "../components/CategoryTile";
import { EmptyState } from "../components/EmptyState";
import { Card, PageHeader } from "../components/PageHeader";
import { MonthBars, RankedBars } from "../components/SpendingCharts";
import { CardSkeleton, ErrorState } from "../components/States";
import { Select } from "../components/ui/field";
import { Segmented } from "../components/ui/segmented";

const PERIODS = PERIOD_LABELS.map(([value, label]) => ({ value, label }));

export function SpendingView() {
  const me = useMe().data;
  const q = useSpending();
  const fx = useFx();
  const [period, setPeriod] = useState<Period>("month");
  const [groupPick, setGroup] = useState("");
  const [categoryPick, setCategory] = useState("");
  const cur = me?.defaultCurrency;
  const rows = useMemo(() => q.data?.rows ?? [], [q.data]);

  const groups = useMemo(() => [...new Map(rows.filter((r) => r.groupId).map((r) => [r.groupId!, r.groupName ?? "Group"]))], [rows]);
  const cats = useMemo(() => CATEGORIES.filter((c) => rows.some((r) => r.category === c.id)), [rows]);
  // A picked group/category that's gone from the data (left, deleted, recategorised) stops filtering (hunt #87).
  const group = groupPick === NON_GROUP || groups.some(([id]) => id === groupPick) ? groupPick : "";
  const category = cats.some((c) => c.id === categoryPick) ? categoryPick : "";
  const today = todayIso(); // in render: "This month" moves on after midnight
  const s = useMemo(() => summarizeSpending(rows, spendingFilter(period, group, category, today), cur ?? "USD", fx.data?.rates ?? {}),
    [rows, period, group, category, today, cur, fx.data]);
  const cat = topWithRest(s.byCategory, 8);
  const converted = s.converted;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Spending" eyebrow="Your share of every expense" titleTestId="spending-title" />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Segmented value={period} onChange={setPeriod} options={PERIODS} testIdPrefix="spending-period" className="max-w-full overflow-x-auto no-scrollbar" />
        <Select pill aria-label="Group" data-testid="spending-group" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">All groups</option>
          {groups.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          <option value={NON_GROUP}>Non-group</option>
        </Select>
        <Select pill aria-label="Category" data-testid="spending-category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Select>
      </div>

      {/* Wait for me (the currency) and rates: otherwise USD flashes, or rows needing a rate read as "nothing spent". */}
      {q.isPending || !cur || (fx.isLoading && rows.some((r) => r.currencyCode !== cur)) /* isLoading: not while paused offline */ ? <div className="grid gap-4 md:grid-cols-2"><CardSkeleton className="h-40 md:col-span-2" /><CardSkeleton className="h-64" /><CardSkeleton className="h-64" /></div>
      : q.error && !q.data ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
      : s.count === 0 && s.missing.length ? <EmptyState title="Exchange rates unavailable" body={`Spending in ${s.missing.join(", ")} can't be converted to ${cur} right now. Try again later.`} />
      : s.count === 0 ? <EmptyState title="Nothing spent here" body="Try a longer period or clear the filters." />
      : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-6 md:col-span-2 md:p-8">
            <p className="micro text-muted">You spent</p>
            <p data-testid="spending-total" className="mt-2 font-display text-[44px] leading-[52px] tracking-[-0.01em] tabular-nums md:text-[56px] md:leading-[60px]">
              {converted && fx.data && <span className="mr-2 text-muted" title="Approximate">≈</span>}{formatMoney(s.total, cur)}
            </p>
            <p className="mt-1 text-[14px] text-muted">
              across {s.count} expense{s.count === 1 ? "" : "s"}
              {converted && fx.data && ` · converted at ${ratesLabel(fx.data.updatedAt)}`}
              {s.missing.length > 0 && ` · ${s.missing.join(", ")} not included (no exchange rate)`}
            </p>
          </Card>
          <Card className="p-6 md:col-span-2">
            <h2 className="mb-4 font-display text-[20px]">By month</h2>
            <MonthBars months={s.byMonth} currency={cur} />
          </Card>
          <Card className="p-6">
            <h2 className="mb-5 font-display text-[20px]">By category</h2>
            <RankedBars testId="spending-categories" currency={cur} total={s.total}
              items={[...cat.shown.map((c) => ({ key: c.category, minor: c.minor, label: <><CategoryTile category={c.category} className="!size-7 [&_svg]:!size-3.5" />{categoryLabel(c.category)}</> })),
                ...(cat.rest > 0n ? [{ key: "__rest", minor: cat.rest, label: "Everything else" }] : [])]} />
          </Card>
          <Card className="p-6">
            <h2 className="mb-5 font-display text-[20px]">By group</h2>
            <RankedBars testId="spending-groups" currency={cur} total={s.total}
              items={s.byGroup.map((g) => ({ key: g.groupId ?? NON_GROUP, minor: g.minor, label: g.name ?? "Non-group" }))} />
          </Card>
          <Card className="p-6 md:col-span-2">
            <h2 className="mb-3 font-display text-[20px]">Biggest expenses</h2>
            <ul className="divide-y divide-border">
              {s.top.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-3">
                  <CategoryTile category={t.category} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{t.description}</span>
                    <span className="block truncate text-[13px] text-muted">{dayLabel(`${t.date}T12:00:00`)} · {t.groupName ?? "Non-group"}</span>
                  </span>
                  <span className="text-right tabular-nums">
                    <b className="block font-semibold">{formatMoney(t.minor, cur)}</b>
                    {t.currencyCode !== cur && <span className="text-[12px] text-muted">{formatMoney(BigInt(t.originalMinor), t.currencyCode)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}

"use client";
// Balance hero (one line per currency) + stat tiles, Friends | Groups list, Add expense + Settle up.
import { useBalances, useMe } from "@repo/api-client/react";
import type { Balances, Money } from "@repo/validator/responses";
import Link from "next/link";
import { ChevronDown, Plus } from "lucide-react";
import { useState } from "react";
import { Avatar, GroupTile } from "../components/Avatar";
import { BalanceBadge } from "../components/BalanceBadge";
import { EmptyState } from "../components/EmptyState";
import { MoneyText } from "../components/MoneyText";
import { PageHeader } from "../components/PageHeader";
import { ErrorState, ListSkeleton, Skeleton } from "../components/States";
import { Button } from "../components/ui/button";
import { Segmented } from "../components/ui/segmented";
import { balanceTone, sortBalances } from "../lib/format";
import { cn } from "../lib/cn";
import { useQueryParams } from "../lib/useQueryParam";

type Row = { id: string; href: string; name: string; balances: Money[]; lead: React.ReactNode };
const lead = (b: Money[]) => b.find((x) => x.amountMinor !== "0")?.amountMinor ?? "0";

function Hero({ totals }: { totals: Balances["totals"] }) {
  const lines = totals.filter((t) => t.netMinor !== "0" || t.owedToMeMinor !== "0" || t.iOweMinor !== "0");
  return (
    <section data-testid="balance-hero" className="relative overflow-hidden rounded-xl border border-border bg-surface p-6 md:p-8">
      <div className="halftone pointer-events-none absolute -right-10 -top-10 size-56 rounded-full opacity-25" aria-hidden />
      <p className="micro text-muted">Total balance</p>
      {lines.length === 0 ? (
        <p className="mt-2 font-serif text-[40px] leading-[44px] tracking-[-0.01em]">You&apos;re all settled up.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {lines.map((t) => {
            const { tone, word } = balanceTone(t.netMinor);
            return (
              <li key={t.currencyCode} data-testid={`dashboard-balance-${t.currencyCode}`} data-minor={t.netMinor} className="flex flex-wrap items-baseline gap-x-3">
                <MoneyText minor={t.netMinor} currency={t.currencyCode} abs className={cn("font-serif text-[40px] leading-[48px] tracking-[-0.01em] md:text-[48px] md:leading-[56px]", tone === "owed" && "text-owed", tone === "owe" && "text-owe")} />
                <span className="text-[15px] text-muted">{tone === "settled" ? "settled up" : word}</span>
              </li>
            );
          })}
        </ul>
      )}
      {lines.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-3">
          {(["iOweMinor", "owedToMeMinor"] as const).map((k) => (
            <div key={k} className="rounded-lg bg-bg-subtle px-4 py-3">
              <p className="micro text-muted">{k === "iOweMinor" ? "You owe" : "You are owed"}</p>
              {lines.map((t) => (
                <MoneyText key={t.currencyCode} minor={t[k]} currency={t.currencyCode} className={cn("block font-serif text-[28px] leading-[34px]", t[k] !== "0" && (k === "iOweMinor" ? "text-owe" : "text-owed"))} />
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function RowList({ rows, kind }: { rows: Row[]; kind: string }) {
  const [showSettled, setShowSettled] = useState(false);
  const open = sortBalances(rows.filter((r) => lead(r.balances) !== "0"), (r) => lead(r.balances));
  const settled = rows.filter((r) => lead(r.balances) === "0");
  if (rows.length === 0)
    return <EmptyState title={kind === "friends" ? "No friends yet." : "No groups yet."} body={kind === "friends" ? "Add a friend to start splitting." : "Start a group for your trip, flat or anything shared."} action={<Link href={`/${kind}`} className="font-semibold text-accent hover:underline">Go to {kind}</Link>} />;
  const item = (r: Row) => (
    <li key={r.id}>
      <Link href={r.href} className="flex items-center gap-3 px-4 py-[14px] transition-colors hover:bg-bg-subtle">
        {r.lead}
        <span className="min-w-16 flex-1 truncate font-semibold">{r.name}</span>
        <BalanceBadge balances={r.balances} className="min-w-0" />
      </Link>
    </li>
  );
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
      {open.map(item)}
      {open.length === 0 && <li className="px-4 py-6 text-center text-muted">You&apos;re all settled up.</li>}
      {settled.length > 0 && (
        <li>
          <button onClick={() => setShowSettled(!showSettled)} className="flex w-full items-center justify-between px-4 py-3 text-[13px] font-semibold text-muted hover:bg-bg-subtle">
            Settled up ({settled.length}) <ChevronDown className={cn("size-4 transition", showSettled && "rotate-180")} />
          </button>
        </li>
      )}
      {showSettled && settled.map(item)}
    </ul>
  );
}

export function DashboardView() {
  const me = useMe().data;
  const q = useBalances();
  const { set } = useQueryParams();
  const [tab, setTab] = useState<"friends" | "groups">("friends");
  const rows: Row[] = !q.data ? [] : tab === "friends"
    ? q.data.friends.map((f) => ({ id: f.user.id, href: `/friends/${f.user.id}`, name: f.user.name, balances: f.balances, lead: <Avatar user={f.user} /> }))
    : q.data.groups.map((g) => ({ id: g.groupId, href: `/groups/${g.groupId}`, name: g.name, balances: g.balances, lead: <GroupTile type="other" /> }));

  return (
    <>
      <PageHeader
        eyebrow={me ? `Hi, ${me.name.split(" ")[0]}` : " "}
        title="Dashboard"
        actions={<>
          <Button variant="secondary" data-testid="dashboard-settle" onClick={() => set({ settle: "1" })}>Settle up</Button>
          <Button data-testid="dashboard-add-expense" onClick={() => set({ add: "1" })}><Plus className="size-4" /> Add expense</Button>
        </>}
      />
      {q.isPending ? <Skeleton className="h-56 w-full rounded-xl" /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <Hero totals={q.data.totals} />}
      <div className="mb-3 mt-10 flex items-center justify-between">
        <Segmented value={tab} onChange={setTab} testIdPrefix="dashboard-tab" options={[{ value: "friends", label: "Friends" }, { value: "groups", label: "Groups" }]} />
      </div>
      {q.isPending ? <ListSkeleton /> : q.data && <RowList key={tab} rows={rows} kind={tab} />}
    </>
  );
}

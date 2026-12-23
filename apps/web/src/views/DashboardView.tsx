"use client";
// Balance hero + Friends | Groups list, Add expense + Settle up; right rail with settle shortcuts and activity (≥lg).
import { useBalances, useFx, useGroups, useMe } from "@repo/api-client/react";
import type { Money } from "@repo/validator/responses";
import { convertMinor, type Rates } from "@repo/core";
import Link from "next/link";
import { ChevronDown, Plus } from "lucide-react";
import { useState } from "react";
import { AddFriendDialog } from "../components/AddFriendDialog";
import { Avatar, GroupTile } from "../components/Avatar";
import { BalanceBadge } from "../components/BalanceBadge";
import { BalanceHero } from "../components/BalanceHero";
import { PendingWrites } from "../components/PendingWrites";
import { DashboardRail } from "../components/DashboardRail";
import { EmptyState } from "../components/EmptyState";
import { ImportCard } from "../components/import/ImportCard";
import { NewGroupDialog } from "../components/NewGroupDialog";
import { PageHeader } from "../components/PageHeader";
import { CardSkeleton, ErrorState, ListSkeleton } from "../components/States";
import { Button } from "../components/ui/button";
import { Segmented } from "../components/ui/segmented";
import { sortBalances } from "../lib/format";
import { cn } from "../lib/cn";
import { useQueryParams } from "../lib/useQueryParam";

type Row = { id: string; href: string; name: string; balances: Money[]; lead: React.ReactNode };
const lead = (b: Money[]) => b.find((x) => x.amountMinor !== "0")?.amountMinor ?? "0";
/** How much a row is worth in my currency, for ordering: raw minor units across currencies made ¥1000 outrank $500 (hunt #10). */
const weight = (b: Money[], cur?: string, rates?: Rates) => b.reduce((s, x) => {
  const v = BigInt(x.amountMinor) < 0n ? -BigInt(x.amountMinor) : BigInt(x.amountMinor);
  return s + ((cur && rates ? convertMinor(v, x.currencyCode, cur, rates) : null) ?? v);
}, 0n);

function RowList({ rows, kind, cur, rates }: { rows: Row[]; kind: "friends" | "groups"; cur?: string; rates?: Rates }) {
  const [showSettled, setShowSettled] = useState(false);
  const [adding, setAdding] = useState(false);
  const open = sortBalances(rows.filter((r) => lead(r.balances) !== "0"), (r) => weight(r.balances, cur, rates));
  const settled = rows.filter((r) => lead(r.balances) === "0");
  if (rows.length === 0)
    return (
      <>
        <EmptyState
          title={kind === "friends" ? "No friends yet" : "No groups yet"}
          body={kind === "friends" ? "Add a friend to start splitting." : "Start a group for your trip, flat or anything shared."}
          action={<Button arrow onClick={() => setAdding(true)}>{kind === "friends" ? "Add a friend" : "Start a group"}</Button>}
        />
        {adding && (kind === "friends" ? <AddFriendDialog onClose={() => setAdding(false)} /> : <NewGroupDialog open onClose={() => setAdding(false)} />)}
      </>
    );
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
          <button type="button" aria-expanded={showSettled} onClick={() => setShowSettled(!showSettled)} className="flex w-full items-center justify-between px-4 py-3 text-[13px] font-semibold text-muted hover:bg-bg-subtle">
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
  const fx = useFx();
  const groups = new Map((useGroups().data ?? []).map((g) => [g.id, g]));
  const { set } = useQueryParams();
  const [tab, setTab] = useState<"friends" | "groups">("friends");
  const rows: Row[] = !q.data ? [] : tab === "friends"
    ? q.data.friends.map((f) => ({ id: f.user.id, href: `/friends/${f.user.id}`, name: f.user.name, balances: f.balances, lead: <Avatar user={f.user} /> }))
    : q.data.groups.map((g) => ({ id: g.groupId, href: `/groups/${g.groupId}`, name: g.name, balances: g.balances, lead: <GroupTile type={groups.get(g.groupId)?.type} cover={groups.get(g.groupId)?.coverUrl} /> }));
  const brandNew = q.data ? q.data.friends.length === 0 && q.data.groups.length === 0 : false;
  const nothingToSettle = q.data?.totals.every((t) => t.netMinor === "0" && t.iOweMinor === "0" && t.owedToMeMinor === "0") ?? false;

  return (
    <>
      {me && ( // phones: the bottom nav has no Account tab
        <Link href="/account" aria-label="Account" data-testid="mobile-account" className="float-right rounded-full md:hidden">
          <Avatar user={me} size={40} />
        </Link>
      )}
      <PageHeader
        title="Dashboard"
        actions={<>
          <Button variant="secondary" data-testid="dashboard-settle" disabled={nothingToSettle} title={nothingToSettle ? "Nothing to settle" : undefined} onClick={() => set({ settle: "1" })}>Settle up</Button>
          <Button data-testid="dashboard-add-expense" onClick={() => set({ add: "1" })}><Plus className="size-4" /> Add expense</Button>
        </>}
      />
      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {brandNew && <ImportCard className="mb-6" />}
          <PendingWrites />
          {q.isPending ? <CardSkeleton className="h-56" /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <BalanceHero totals={q.data.totals} defaultCurrency={me?.defaultCurrency} rates={fx.data?.rates} ratesAt={fx.data?.updatedAt} />}
          <div className="mb-3 mt-10 flex items-center justify-between">
            <Segmented value={tab} onChange={setTab} testIdPrefix="dashboard-tab" options={[{ value: "friends", label: "Friends" }, { value: "groups", label: "Groups" }]} />
          </div>
          {q.isPending ? <ListSkeleton /> : q.data && <RowList key={tab} rows={rows} kind={tab} cur={me?.defaultCurrency} rates={fx.data?.rates} />}
        </div>
        <DashboardRail />
      </div>
    </>
  );
}

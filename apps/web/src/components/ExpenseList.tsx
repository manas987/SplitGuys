"use client";
// Infinite expense list grouped under month dividers; rows open the drawer via ?expense=<id>.
import { monthLabel } from "@repo/core";
import type { ExpenseFilter } from "@repo/api-client";
import { retryWrite, type PendingExpense, useExpenses, useGroups, searchPending, useMe, useWithPending } from "@repo/api-client/react";
import { useQueryClient } from "@tanstack/react-query";
import type { Expense } from "@repo/validator/responses";
import type { ReactNode } from "react";
import { useQueryParams } from "../lib/useQueryParam";
import { EmptyState } from "./EmptyState";
import { ExpenseRow } from "./ExpenseRow";
import { InfiniteSentinel } from "./InfiniteSentinel";
import { PendingWrites } from "./PendingWrites";
import { ErrorState, ListSkeleton } from "./States";

export function groupByMonth(items: Expense[]): [string, Expense[]][] {
  const out = new Map<string, Expense[]>();
  for (const e of items) {
    const k = e.date.slice(0, 7);
    out.set(k, [...(out.get(k) ?? []), e]);
  }
  return [...out.entries()];
}

/** `showGroup` appends "· Group name" to each row's meta (lists that span groups). */
/** Unconfirmed adds, edits and deletes show in place (with a "Saving" mark); only queued comments list on top. */
export function ExpenseList(props: { filter?: ExpenseFilter; empty?: ReactNode; showGroup?: boolean }) {
  return (
    <>
      <PendingWrites only={props.filter} />
      <Expenses {...props} />
    </>
  );
}

function Expenses({ filter, empty, showGroup }: { filter?: ExpenseFilter; empty?: ReactNode; showGroup?: boolean }) {
  const q = useExpenses(filter);
  const me = useMe().data;
  const groupNames = new Map((useGroups().data ?? []).map((g) => [g.id, g.name]));
  const { set } = useQueryParams();
  const qc = useQueryClient();
  const saved = q.data?.pages.flatMap((p) => p.items) ?? [];
  const merged = useWithPending(saved, filter);
  const items = filter?.q ? searchPending(merged, String(filter.q)) : merged; // unsaved rows matched locally (hunt #35)
  if (filter?.q && q.isPending && q.fetchStatus === "paused") return <EmptyState title="You're offline" body="Search needs a connection." />;
  if (q.isPending || !me) return <ListSkeleton rows={5} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (items.length === 0) return <>{empty ?? <EmptyState title="Nothing to split yet" body="Add an expense and it will show up here." />}</>;
  return (
    <div className="space-y-6">
      {groupByMonth(items).map(([month, rows]) => (
        <section key={month}>
          <h3 className="micro mb-2 px-1 text-muted">{monthLabel(`${month}-01`)}</h3>
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {rows.map((e) => {
              const p = "pendingKey" in e ? (e as PendingExpense) : null;
              const open = p ? (p.failed ? () => retryWrite(qc, p.pendingKey) : undefined) : (id: string) => set({ expense: id });
              return <ExpenseRow key={e.id} expense={e} meId={me.id} onOpen={open} saving={!!p && !p.failed} failed={p?.failed} groupName={showGroup && e.groupId ? groupNames.get(e.groupId) : undefined} />;
            })}
          </div>
        </section>
      ))}
      <InfiniteSentinel hasNext={q.hasNextPage} loading={q.isFetchingNextPage} failed={q.isFetchNextPageError} onLoad={() => void q.fetchNextPage()} />
    </div>
  );
}

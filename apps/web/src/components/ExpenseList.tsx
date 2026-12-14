"use client";
// Infinite expense list grouped under month dividers; rows open the drawer via ?expense=<id>.
import type { ExpenseFilter } from "@repo/api-client";
import { useExpenses, useGroups, useMe } from "@repo/api-client/react";
import type { Expense } from "@repo/validator/responses";
import type { ReactNode } from "react";
import { monthLabel } from "../lib/format";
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
/** Queued offline writes for the same filter sit on top until they sync. */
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
  if (q.isPending || !me) return <ListSkeleton rows={5} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const items = q.data.pages.flatMap((p) => p.items);
  if (items.length === 0) return <>{empty ?? <EmptyState title="Nothing to split yet" body="Add an expense and it will show up here." />}</>;
  return (
    <div className="space-y-6">
      {groupByMonth(items).map(([month, rows]) => (
        <section key={month}>
          <h3 className="micro mb-2 px-1 text-muted">{monthLabel(`${month}-01`)}</h3>
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {rows.map((e) => <ExpenseRow key={e.id} expense={e} meId={me.id} onOpen={(id) => set({ expense: id })} groupName={showGroup && e.groupId ? groupNames.get(e.groupId) : undefined} />)}
          </div>
        </section>
      ))}
      <InfiniteSentinel hasNext={q.hasNextPage} loading={q.isFetchingNextPage} onLoad={() => q.fetchNextPage()} />
    </div>
  );
}

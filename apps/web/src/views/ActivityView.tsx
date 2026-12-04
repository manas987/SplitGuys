"use client";
// Reverse-chronological feed under day headers; infinite scroll; deleted-expense entries have Restore.
import { useActivity, useGroups, useMe, useRestoreExpense } from "@repo/api-client/react";
import type { Activity } from "@repo/validator/responses";
import { ArrowRightLeft, MessageCircle, Receipt, Users } from "lucide-react";
import { useState } from "react";
import { Avatar } from "../components/Avatar";
import { EmptyState } from "../components/EmptyState";
import { InfiniteSentinel } from "../components/InfiniteSentinel";
import { MoneyText } from "../components/MoneyText";
import { PageHeader } from "../components/PageHeader";
import { ErrorState, ListSkeleton } from "../components/States";
import { Button } from "../components/ui/button";
import { Chip } from "../components/ui/segmented";
import { activityText, balanceTone, dayLabel, relativeTime } from "../lib/format";
import { cn } from "../lib/cn";
import { useQueryParams } from "../lib/useQueryParam";

const FILTERS = { all: "All", expenses: "Expenses", payments: "Payments", comments: "Comments" } as const;
type Filter = keyof typeof FILTERS;
const matches = (f: Filter, t: Activity["type"]) =>
  f === "all" || (f === "expenses" && t.startsWith("expense_")) || (f === "payments" && t === "payment_created") || (f === "comments" && t === "comment_created");
const badge = (t: Activity["type"]) =>
  t === "payment_created" ? ArrowRightLeft : t === "comment_created" ? MessageCircle : t.startsWith("expense_") ? Receipt : Users;

function Item({ a, meId, groupName }: { a: Activity; meId: string; groupName?: string }) {
  const restore = useRestoreExpense();
  const { set } = useQueryParams();
  const Icon = badge(a.type);
  const effect = a.myEffect && a.myEffect.amountMinor !== "0" ? a.myEffect : null;
  const tone = effect ? balanceTone(effect.amountMinor) : null;
  const openable = a.expenseId && a.type !== "expense_deleted";
  return (
    <li data-testid="activity-item" data-type={a.type} className="flex items-start gap-3 px-4 py-[14px]">
      <span className="relative shrink-0">
        <Avatar user={a.actor} />
        <span className="absolute -bottom-1 -right-1 inline-flex size-5 items-center justify-center rounded-full border-2 border-surface bg-ink text-on-ink"><Icon className="size-2.5" /></span>
      </span>
      <button type="button" disabled={!openable} onClick={() => openable && set({ expense: a.expenseId })} className="min-w-0 flex-1 text-left disabled:cursor-default">
        <span className="block text-[15px] leading-[21px]">{activityText(a, meId, groupName)}</span>
        <span className="mt-0.5 block text-[13px] text-muted">
          {effect && tone && (
            <span className={tone.tone === "owed" ? "text-owed" : "text-owe"}>
              {tone.tone === "owed" ? "You get back " : "You owe "}<MoneyText minor={effect.amountMinor} currency={effect.currencyCode} abs /> ·{" "}
            </span>
          )}
          {relativeTime(a.createdAt)}
        </span>
      </button>
      {a.type === "expense_deleted" && a.expenseId && (
        <Button size="sm" variant="secondary" data-testid="activity-restore" loading={restore.isPending} onClick={() => restore.mutate(a.expenseId!)}>Restore</Button>
      )}
    </li>
  );
}

export function ActivityView() {
  const q = useActivity();
  const me = useMe().data;
  const groupNames = new Map((useGroups().data ?? []).map((g) => [g.id, g.name]));
  const [filter, setFilter] = useState<Filter>("all");
  const items = (q.data?.pages.flatMap((p) => p.items) ?? []).filter((a) => matches(filter, a.type));
  const days = new Map<string, Activity[]>();
  for (const a of items) days.set(dayLabel(a.createdAt), [...(days.get(dayLabel(a.createdAt)) ?? []), a]);

  return (
    <>
      <PageHeader title="Activity" />
      <div className="mb-5 flex flex-wrap gap-2">
        {(Object.keys(FILTERS) as Filter[]).map((f) => <Chip key={f} active={filter === f} onClick={() => setFilter(f)}>{FILTERS[f]}</Chip>)}
      </div>
      {q.isPending || !me ? <ListSkeleton rows={6} /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : items.length === 0 ? (
        <EmptyState variant="meadow" title="All quiet." body="Expenses, payments and comments from your groups and friends show up here." />
      ) : (
        <div className="space-y-6">
          {[...days.entries()].map(([day, rows]) => (
            <section key={day}>
              <h2 className="micro mb-2 px-1 text-muted">{day}</h2>
              <ul className={cn("divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface")}>
                {rows.map((a) => <Item key={a.id} a={a} meId={me.id} groupName={a.groupId ? groupNames.get(a.groupId) : undefined} />)}
              </ul>
            </section>
          ))}
          <InfiniteSentinel hasNext={q.hasNextPage} loading={q.isFetchingNextPage} onLoad={() => q.fetchNextPage()} />
        </div>
      )}
    </>
  );
}

"use client";
// Reverse-chronological feed under day headers; infinite scroll; deleted-expense entries have Restore.
import { activityEffect, activityText, dayLabel, relativeTime, restorableIds } from "@repo/core";
import { toast } from "../lib/toast";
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
import { cn } from "../lib/cn";
import { useQueryParams } from "../lib/useQueryParam";

const FILTERS = { all: "All", expenses: "Expenses", payments: "Payments", comments: "Comments" } as const;
type Filter = keyof typeof FILTERS;
const matches = (f: Filter, t: Activity["type"]) =>
  f === "all" || (f === "expenses" && t.startsWith("expense_")) || (f === "payments" && t === "payment_created") || (f === "comments" && t === "comment_created");
const badge = (t: Activity["type"]) =>
  t === "payment_created" ? ArrowRightLeft : t === "comment_created" ? MessageCircle : t.startsWith("expense_") ? Receipt : Users;

/** Actor and quoted objects in semibold, the rest regular. */
function Bold({ text, actor }: { text: string; actor: string }) {
  const rest = text.startsWith(actor) ? text.slice(actor.length) : text;
  return (
    <>
      {text.startsWith(actor) && <b className="font-semibold">{actor}</b>}
      {rest.split(/(“[^”]*”)/).map((part, i) => (part.startsWith("“") && i === 1 ? <b key={i} className="font-semibold">{part}</b> : part))}
    </>
  );
}

function Item({ a, meId, groupName, userName, canRestore }: { a: Activity; meId: string; groupName?: string; userName: (id: string) => string | undefined; canRestore: boolean }) {
  const restore = useRestoreExpense();
  const { set } = useQueryParams();
  const Icon = badge(a.type);
  const effect = a.myEffect;
  const tone = effect ? activityEffect(a.type, effect.amountMinor) : null;
  const openable = a.expenseId && a.type !== "expense_deleted";
  return (
    <li data-testid="activity-item" data-type={a.type} className="flex items-start gap-3 px-4 py-[14px]">
      <span className="relative shrink-0">
        <Avatar user={a.actor} />
        <span className="absolute -bottom-1 -right-1 inline-flex size-5 items-center justify-center rounded-full border-2 border-surface bg-ink text-on-ink"><Icon className="size-2.5" /></span>
      </span>
      <button type="button" disabled={!openable} onClick={() => openable && set({ expense: a.expenseId })} className="min-w-0 flex-1 text-left disabled:cursor-default">
        <span className="block text-[15px] leading-[21px]"><Bold text={activityText(a, meId, groupName, userName)} actor={a.actor.id === meId ? "You" : a.actor.name} /></span>
        <span className="mt-0.5 block text-[13px] text-muted">
          {effect && tone && (
            <span className={tone.tone === "owed" ? "text-owed" : "text-owe"}>
              {tone.word}<MoneyText minor={effect.amountMinor} currency={effect.currencyCode} abs />{tone.after} ·{" "}
            </span>
          )}
          {relativeTime(a.createdAt)}
        </span>
      </button>
      {canRestore && a.expenseId && (
        <Button size="sm" variant="secondary" data-testid="activity-restore" loading={restore.isPending}
          onClick={() => restore.mutate(a.expenseId!, { onSuccess: () => toast("Expense restored"), onError: () => toast("Couldn't restore it. Try again.") })}>Restore</Button>
      )}
    </li>
  );
}

export function ActivityView() {
  const q = useActivity();
  const me = useMe().data;
  const groups = useGroups().data ?? [];
  const groupNames = new Map(groups.map((g) => [g.id, g.name]));
  const people = new Map(groups.flatMap((g) => g.members.map((m) => [m.id, m.name] as const)));
  const [filter, setFilter] = useState<Filter>("all");
  const all = q.data?.pages.flatMap((p) => p.items) ?? [];
  const restorable = restorableIds(all); // only the newest delete of an expense that nothing restored since
  const items = all.filter((a) => matches(filter, a.type));
  const days = new Map<string, Activity[]>();
  for (const a of items) days.set(dayLabel(a.createdAt), [...(days.get(dayLabel(a.createdAt)) ?? []), a]);

  return (
    <>
      <PageHeader title="Activity" />
      <div className="no-scrollbar -mx-5 mb-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
        {(Object.keys(FILTERS) as Filter[]).map((f) => <Chip key={f} active={filter === f} onClick={() => setFilter(f)}>{FILTERS[f]}</Chip>)}
      </div>
      {q.isPending || !me ? <ListSkeleton rows={6} /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : items.length === 0 ? (
        <>
          {filter === "all"
            ? <EmptyState title="No activity yet" body="Expenses, payments and comments from your groups and friends show up here." />
            : <EmptyState title={`No ${FILTERS[filter].toLowerCase()} ${q.hasNextPage ? "loaded yet" : "yet"}`} body={q.hasNextPage ? "Older activity is still loading." : "Try another filter."} />}
          {/* A filter can match nothing on the loaded pages: keep loading older ones. */}
          <InfiniteSentinel hasNext={q.hasNextPage} loading={q.isFetchingNextPage} onLoad={() => q.fetchNextPage()} />
        </>
      ) : (
        <div className="space-y-6">
          {[...days.entries()].map(([day, rows]) => (
            <section key={day}>
              <h2 className="micro mb-2 px-1 text-muted">{day}</h2>
              <ul className={cn("divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface")}>
                {rows.map((a) => <Item key={a.id} a={a} meId={me.id} groupName={a.groupId ? groupNames.get(a.groupId) : undefined} userName={(id) => people.get(id)} canRestore={restorable.has(a.id)} />)}
              </ul>
            </section>
          ))}
          <InfiniteSentinel hasNext={q.hasNextPage} loading={q.isFetchingNextPage} onLoad={() => q.fetchNextPage()} />
        </div>
      )}
    </>
  );
}

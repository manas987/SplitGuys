"use client";
// Group detail: header, Expenses | Balances, right rail with members (≥lg).
import { groupTotalsLine } from "@repo/core";
import { useFx, useGroup, useMe, useRestoreGroup } from "@repo/api-client/react";
import { isApiError } from "@repo/api-client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Plus, Settings } from "lucide-react";
import { ShareInviteButton } from "../components/InviteLink";
import { useState } from "react";
import { AvatarStack, GroupTile } from "../components/Avatar";
import { BalanceBadge } from "../components/BalanceBadge";
import { EmptyState } from "../components/EmptyState";
import { ExpenseList } from "../components/ExpenseList";
import { GroupBalances } from "../components/GroupBalances";
import { MyGroupDebts } from "../components/MyGroupDebts";
import { NotFound } from "../components/NotFound";
import { PageHeader } from "../components/PageHeader";
import { ErrorState, ListSkeleton, Skeleton } from "../components/States";
import { Button, buttonStyles } from "../components/ui/button";
import { Segmented } from "../components/ui/segmented";
import { toast } from "../lib/toast";
import { useQueryParams } from "../lib/useQueryParam";

export function GroupView() {
  const { id } = useParams<{ id: string }>();
  const q = useGroup(id);
  const me = useMe().data;
  const { set } = useQueryParams();
  const [tab, setTab] = useState<"expenses" | "balances">("expenses");
  const restore = useRestoreGroup();
  const rates = useFx().data?.rates;

  if (isApiError(q.error, "NOT_FOUND")) return <NotFound />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending || !me) return <div className="space-y-6"><Skeleton className="h-16 w-2/3" /><ListSkeleton rows={6} /></div>;
  const g = q.data;
  const add = () => set({ add: "1", groupId: g.id });
  const totals = groupTotalsLine(g.totals ?? [], g.defaultCurrency, rates); // ?? []: caches saved before totals existed

  return (
    <div className="grid gap-10 xl:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        <Link href="/groups" aria-label="Back to groups" data-testid="group-back" className={buttonStyles({ size: "icon", variant: "secondary", className: "-mt-1 mb-4 lg:hidden" })}>
          <ArrowLeft className="size-[18px]" />
        </Link>
        {/* eslint-disable-next-line @next/next/no-img-element -- auth-checked API image, not optimisable */}
        {g.coverUrl && <img data-testid="group-cover" src={g.coverUrl} alt="" className="mb-5 h-36 w-full rounded-lg border border-border object-cover md:h-48" />}
        <PageHeader
          title={<span data-testid="group-title">{g.name}</span>}
          eyebrow={<span className="flex items-center gap-2"><GroupTile type={g.type} size={32} /><span className="capitalize">{g.type}</span>{g.deletedAt && <span className="micro rounded-full bg-warning-bg px-2 py-0.5 text-text">Deleted</span>}</span>}
          actions={<>
            {!g.deletedAt && <>
              <ShareInviteButton groupId={g.id} groupName={g.name} />
              <Button variant="secondary" data-testid="group-settle" onClick={() => set({ settle: "1", groupId: g.id })}>Settle up</Button>
              <Button data-testid="group-add-expense" onClick={add}><Plus className="size-4" /> Add expense</Button>
            </>}
            <Link href={`/groups/${g.id}/settings`} aria-label="Group settings" data-testid="group-settings-link" className={buttonStyles({ size: "icon", variant: "secondary" })}><Settings className="size-[18px]" /></Link>
          </>}
        >
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <AvatarStack users={g.members} size={32} />
            <BalanceBadge balances={g.myBalances} />
          </div>
          {totals && (
            <p data-testid="group-totals" className="mt-2 text-[13px] text-muted">
              Total spent <span className="font-semibold text-text">{totals.spent}</span> · Your share <span className="font-semibold text-text">{totals.mine}</span>
            </p>
          )}
        </PageHeader>
        {g.deletedAt && (
          <div role="status" data-testid="group-deleted-banner" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-warning-bg px-4 py-3 text-[14px]">
            <span>This group was deleted. Restore it to add expenses again.</span>
            <Button variant="secondary" data-testid="group-restore-banner" loading={restore.isPending}
              onClick={() => restore.mutate(g.id, { onSuccess: () => toast("Group restored"), onError: () => toast("Couldn't restore the group. Try again.") })}>Restore</Button>
          </div>
        )}
        <Segmented value={tab} onChange={setTab} testIdPrefix="group-tab" className="mb-5" options={[{ value: "expenses", label: "Expenses" }, { value: "balances", label: "Balances" }]} />
        {tab === "expenses" ? (
          <ExpenseList filter={{ groupId: g.id }} empty={<EmptyState title="Nothing to split yet" body={g.deletedAt ? "This group was deleted." : "Add the first expense for this group."} action={g.deletedAt ? undefined : <Button onClick={add} arrow>Add expense</Button>} />} />
        ) : (
          <GroupBalances group={g} meId={me.id} />
        )}
      </div>
      <aside className="hidden space-y-6 xl:block">
        <MyGroupDebts group={g} meId={me.id} />
      </aside>
    </div>
  );
}

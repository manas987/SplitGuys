"use client";
// Group detail: header, Expenses | Balances, right rail with members (≥lg).
import { useGroup, useMe } from "@repo/api-client/react";
import { isApiError } from "@repo/api-client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Plus, Settings } from "lucide-react";
import { useState } from "react";
import { Avatar, AvatarStack, GroupTile } from "../components/Avatar";
import type { Money } from "@repo/validator/responses";
import { BalanceBadge, toneText } from "../components/BalanceBadge";
import { MoneyText } from "../components/MoneyText";
import { balanceTone } from "../lib/format";
import { EmptyState } from "../components/EmptyState";
import { ExpenseList } from "../components/ExpenseList";
import { GroupBalances } from "../components/GroupBalances";
import { NotFound } from "../components/NotFound";
import { Card, PageHeader, SectionLabel } from "../components/PageHeader";
import { ErrorState, ListSkeleton, Skeleton } from "../components/States";
import { Button, buttonStyles } from "../components/ui/button";
import { Segmented } from "../components/ui/segmented";
import { useQueryParams } from "../lib/useQueryParam";

/** Rail: a member's net in this group, "gets back" / "owes", per currency. */
function MemberNet({ balances }: { balances: Money[] }) {
  const list = balances.filter((b) => b.amountMinor !== "0");
  if (list.length === 0) return <span className="text-[12px] text-muted">settled</span>;
  return (
    <span className="flex flex-col items-end text-right text-[13px]">
      {list.map((b) => {
        const { tone } = balanceTone(b.amountMinor);
        return (
          <span key={b.currencyCode} className={toneText[tone]}>
            {tone === "owed" ? "gets " : "owes "}<MoneyText minor={b.amountMinor} currency={b.currencyCode} abs className="font-semibold" />
          </span>
        );
      })}
    </span>
  );
}

export function GroupView() {
  const { id } = useParams<{ id: string }>();
  const q = useGroup(id);
  const me = useMe().data;
  const { set } = useQueryParams();
  const [tab, setTab] = useState<"expenses" | "balances">("expenses");

  if (isApiError(q.error, "NOT_FOUND")) return <NotFound />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending || !me) return <div className="space-y-6"><Skeleton className="h-16 w-2/3" /><ListSkeleton rows={6} /></div>;
  const g = q.data;
  const add = () => set({ add: "1", groupId: g.id });

  const net = (id: string) => g.memberBalances.find((b) => b.userId === id)?.balances ?? [];

  return (
    <div className="grid gap-10 xl:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        <Link href="/groups" aria-label="Back to groups" data-testid="group-back" className={buttonStyles({ size: "icon", variant: "secondary", className: "-mt-1 mb-4 lg:hidden" })}>
          <ArrowLeft className="size-[18px]" />
        </Link>
        <PageHeader
          title={<span data-testid="group-title">{g.name}</span>}
          eyebrow={<span className="flex items-center gap-2"><GroupTile type={g.type} size={32} /><span className="capitalize">{g.type}</span>{g.deletedAt && <span className="micro rounded-full bg-warning-bg px-2 py-0.5 text-text">Deleted</span>}</span>}
          actions={<>
            <Button variant="secondary" data-testid="group-settle" onClick={() => set({ settle: "1", groupId: g.id })}>Settle up</Button>
            <Button data-testid="group-add-expense" onClick={add}><Plus className="size-4" /> Add expense</Button>
            <Link href={`/groups/${g.id}/settings`} aria-label="Group settings" data-testid="group-settings-link" className={buttonStyles({ size: "icon", variant: "secondary" })}><Settings className="size-[18px]" /></Link>
          </>}
        >
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <AvatarStack users={g.members} size={32} />
            <BalanceBadge balances={g.myBalances} />
          </div>
        </PageHeader>
        <Segmented value={tab} onChange={setTab} testIdPrefix="group-tab" className="mb-5" options={[{ value: "expenses", label: "Expenses" }, { value: "balances", label: "Balances" }]} />
        {tab === "expenses" ? (
          <ExpenseList filter={{ groupId: g.id }} empty={<EmptyState title="Nothing to split yet." body="Add the first expense for this group." action={<Button onClick={add} arrow>Add expense</Button>} />} />
        ) : (
          <GroupBalances group={g} meId={me.id} />
        )}
      </div>
      <aside className="hidden space-y-6 xl:block">
        <Card className="p-5">
          <SectionLabel className="px-0">Your balance</SectionLabel>
          <BalanceBadge balances={g.myBalances} className="justify-start" />
          <p className="mt-3 text-[13px] text-muted">{g.simplifyDebts ? "Debts are simplified." : "Debts are shown as recorded."}</p>
        </Card>
        <Card className="p-5">
          <SectionLabel className="px-0">Members · {g.members.length}</SectionLabel>
          <ul className="space-y-3">
            {g.members.map((m) => (
              <li key={m.id} className="flex items-center gap-3">
                <Avatar user={m} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{m.id === me.id ? "You" : m.name}</span>
                  {m.status === "invited" && <span className="block text-[12px] text-muted">invited</span>}
                </span>
                <MemberNet balances={net(m.id)} />
              </li>
            ))}
          </ul>
        </Card>
      </aside>
    </div>
  );
}

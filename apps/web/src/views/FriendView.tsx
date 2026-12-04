"use client";
// Friend detail: avatar 88, overall balance, per-group breakdown, shared expenses, Settle up.
import { isApiError } from "@repo/api-client";
import { useFriend, useRemoveFriend } from "@repo/api-client/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Avatar, GroupTile } from "../components/Avatar";
import { BalanceBadge } from "../components/BalanceBadge";
import { ExpenseList } from "../components/ExpenseList";
import { NotFound } from "../components/NotFound";
import { SectionLabel } from "../components/PageHeader";
import { ErrorState, ListSkeleton, Skeleton } from "../components/States";
import { Button } from "../components/ui/button";
import { FormError } from "../components/ui/field";
import { useQueryParams } from "../lib/useQueryParam";

export function FriendView() {
  const { id } = useParams<{ id: string }>();
  const q = useFriend(id);
  const remove = useRemoveFriend();
  const router = useRouter();
  const { set } = useQueryParams();

  if (isApiError(q.error, "NOT_FOUND")) return <NotFound />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <div className="space-y-6"><Skeleton className="size-[88px] rounded-full" /><ListSkeleton /></div>;
  const f = q.data;

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end gap-5">
        <Avatar user={f.user} size={88} />
        <div className="min-w-0 flex-1">
          <h1 data-testid="friend-title" className="truncate font-serif text-[40px] leading-[44px] tracking-[-0.01em]">{f.user.name}</h1>
          <p className="mb-2 text-[13px] text-muted">{f.user.email}{f.user.status === "invited" && " · invited"}</p>
          <BalanceBadge balances={f.balances} className="justify-start" />
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" data-testid="friend-settle" onClick={() => set({ settle: "1", friendId: f.user.id })}>Settle up</Button>
          <Button data-testid="friend-add-expense" onClick={() => set({ add: "1", friendId: f.user.id })}><Plus className="size-4" /> Add expense</Button>
        </div>
      </header>

      {f.groups.length > 0 && (
        <section>
          <SectionLabel>Balance by group</SectionLabel>
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {f.groups.map((g) => {
              const inner = (
                <>
                  <GroupTile type="other" size={32} />
                  <span className="flex-1 truncate font-semibold">{g.groupName ?? "Non-group expenses"}</span>
                  <BalanceBadge balances={g.balances} />
                </>
              );
              return (
                <li key={g.groupId ?? "none"}>
                  {g.groupId ? <Link href={`/groups/${g.groupId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-bg-subtle">{inner}</Link> : <div className="flex items-center gap-3 px-4 py-3">{inner}</div>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <SectionLabel>Shared expenses</SectionLabel>
        <ExpenseList filter={{ friendId: f.user.id }} />
      </section>

      <section className="border-t border-border pt-6">
        <Button variant="danger" size="sm" data-testid="friend-remove" loading={remove.isPending}
          onClick={() => confirm(`Remove ${f.user.name} from your friends?`) && remove.mutate(f.user.id, { onSuccess: () => router.push("/friends") })}>
          Remove friend
        </Button>
        <FormError>{remove.error && (isApiError(remove.error, "BALANCE_NOT_ZERO") ? "Settle up before removing this friend." : remove.error.message)}</FormError>
      </section>
    </div>
  );
}

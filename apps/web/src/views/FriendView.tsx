"use client";
// Friend detail: avatar 88, overall balance, per-group breakdown, shared expenses, Settle up.
// People you only share a group with (not friends yet) get a small "add as friend" page instead of a 404.
import { userMeta } from "@repo/core";
import { isApiError } from "@repo/api-client";
import { useAddFriend, useBalances, useFriend, useGroups, useRemoveFriend } from "@repo/api-client/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { MoreHorizontal, Plus, UserMinus, UserPlus } from "lucide-react";
import { DropdownMenu as M } from "radix-ui";
import { Avatar, GroupTile } from "../components/Avatar";
import { BalanceBadge } from "../components/BalanceBadge";
import { useConfirm } from "../components/ConfirmDialog";
import { ExpenseList } from "../components/ExpenseList";
import { NotFound } from "../components/NotFound";
import { SectionLabel } from "../components/PageHeader";
import { ErrorState, ListSkeleton, Skeleton } from "../components/States";
import { Button } from "../components/ui/button";
import { FormError } from "../components/ui/field";
import { toast } from "../lib/toast";
import { useQueryParams } from "../lib/useQueryParam";

function NotAFriend({ id }: { id: string }) {
  const balances = useBalances();
  const add = useAddFriend();
  const person = balances.data?.friends.find((f) => f.user.id === id);
  if (balances.isPending) return <ListSkeleton rows={2} />;
  if (!person) return <NotFound />;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <Avatar user={person.user} size={88} />
      <div className="min-w-0 flex-1">
        <h1 className="truncate font-display text-[40px] leading-[44px] tracking-[-0.01em]">{person.user.name}</h1>
        <p className="mb-2 text-[13px] text-muted">{person.user.status === "deleted" ? "This account was deleted." : "You share a group but aren\u2019t friends yet."}</p>
        <BalanceBadge balances={person.balances} className="justify-start" />
      </div>
      {person.user.status !== "deleted" && (
        <Button loading={add.isPending} onClick={() => add.mutate({ userId: person.user.id }, { onSuccess: () => toast(`${person.user.name} added as a friend`) })}>
          <Plus className="size-4" /> Add as friend
        </Button>
      )}
    </div>
  );
}

export function FriendView() {
  const { id } = useParams<{ id: string }>();
  const q = useFriend(id);
  const groups = new Map((useGroups().data ?? []).map((g) => [g.id, g]));
  const remove = useRemoveFriend();
  const befriend = useAddFriend();
  const router = useRouter();
  const { set } = useQueryParams();
  const { ask, dialog } = useConfirm();

  if (isApiError(q.error, "NOT_FOUND")) return <NotAFriend id={id} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <div className="space-y-6"><Skeleton className="size-[88px] rounded-full" /><ListSkeleton /></div>;
  const f = q.data;
  const removeFriend = () =>
    ask({
      title: `Remove ${f.user.name}?`, body: "They'll leave your friends list. Shared groups and expenses stay.", confirmLabel: "Remove friend",
      onConfirm: () => remove.mutate(f.user.id, { onSuccess: () => (toast(`${f.user.name} removed`), router.push("/friends")) }),
    });

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-center gap-5">
        <Avatar user={f.user} size={88} />
        <div className="min-w-0 flex-1">
          <h1 data-testid="friend-title" className="truncate font-display text-[40px] leading-[44px] tracking-[-0.01em]">{f.user.name}</h1>
          <p className="mb-2 text-[13px] text-muted">{userMeta(f.user)}</p>
          <BalanceBadge balances={f.balances} className="justify-start" />
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" data-testid="friend-settle" onClick={() => set({ settle: "1", friendId: f.user.id })}>Settle up</Button>
          {/* Not a friend (only a co-member) or deleted: friend-only actions would just fail (hunt #92). */}
          {f.isFriend === false ? (
            f.user.status !== "deleted" && <Button data-testid="friend-befriend" loading={befriend.isPending}
              onClick={() => befriend.mutate({ userId: f.user.id }, { onSuccess: () => toast(`${f.user.name} added as a friend`) })}>
              <UserPlus className="size-4" /> Add as friend
            </Button>
          ) : (
          <>
          <Button data-testid="friend-add-expense" onClick={() => set({ add: "1", friendId: f.user.id })}><Plus className="size-4" /> Add expense</Button>
          <M.Root modal={false}>
            <M.Trigger aria-label="More actions" data-testid="friend-more" className="hit inline-flex size-10 items-center justify-center rounded-full border border-border bg-surface hover:bg-bg-subtle">
              <MoreHorizontal className="size-[18px]" />
            </M.Trigger>
            <M.Portal>
              <M.Content align="end" sideOffset={6} className="z-50 min-w-44 rounded-lg border border-border bg-surface p-1 shadow-2">
                <M.Item data-testid="friend-remove" onSelect={removeFriend} className="flex h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-[14px] font-semibold text-danger outline-none data-[highlighted]:bg-bg-subtle">
                  <UserMinus className="size-4" /> Remove friend
                </M.Item>
              </M.Content>
            </M.Portal>
          </M.Root>
          </>
          )}
        </div>
      </header>
      <FormError>{remove.error && (isApiError(remove.error, "BALANCE_NOT_ZERO") ? "Settle up before removing this friend." : remove.error.message)}</FormError>

      {f.groups.length > 0 && (
        <section>
          <SectionLabel>Balance by group</SectionLabel>
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {f.groups.map((g) => {
              const inner = (
                <>
                  <GroupTile type={g.groupId ? groups.get(g.groupId)?.type : undefined} cover={g.groupId ? groups.get(g.groupId)?.coverUrl : undefined} size={32} />
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="min-w-0 flex-1 basis-full truncate font-semibold sm:basis-auto">{g.groupName ?? "Non-group expenses"}</span>
                    <BalanceBadge balances={g.balances} className="justify-start sm:justify-end" />
                  </span>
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
        <ExpenseList filter={{ friendId: f.user.id }} showGroup />
      </section>
      {dialog}
    </div>
  );
}

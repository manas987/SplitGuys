"use client";
// Friends plus people you share a group with (the same set the sidebar and dashboard list, audit #56).
// Non-friends show "in your groups" and an Add button; friends link to their page.
import { useAddFriend, useBalances, useFriends } from "@repo/api-client/react";
import type { Friend } from "@repo/validator/responses";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search, UserPlus } from "lucide-react";
import { useState } from "react";
import { AddFriendDialog } from "../components/AddFriendDialog";
import { Avatar } from "../components/Avatar";
import { BalanceBadge } from "../components/BalanceBadge";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { ErrorState, ListSkeleton } from "../components/States";
import { Button } from "../components/ui/button";
import { emailLine } from "../components/userLine";
import { toast } from "../lib/toast";

function Row({ f, friend }: { f: Friend; friend: boolean }) {
  const add = useAddFriend();
  const body = (
    <>
      <Avatar user={f.user} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{f.user.name}</span>
        <span className="block truncate text-[13px] text-muted">{friend ? emailLine(f.user) : `In your groups · not a friend yet${f.user.status === "invited" ? " · invited" : ""}`}</span>
      </span>
      <BalanceBadge balances={f.balances} className="min-w-0" />
    </>
  );
  if (friend)
    return <Link href={`/friends/${f.user.id}`} data-testid="friend-row" className="flex items-center gap-3 px-4 py-[14px] transition-colors hover:bg-bg-subtle">{body}</Link>;
  return (
    <div data-testid="friend-row" className="flex flex-wrap items-center gap-3 px-4 py-[14px]">
      {body}
      {f.user.status !== "deleted" && <Button size="sm" variant="secondary" loading={add.isPending} onClick={() => add.mutate({ email: f.user.email }, { onSuccess: () => toast(`${f.user.name} added as a friend`) })}>Add</Button>}
    </div>
  );
}

export function FriendsView() {
  const q = useFriends();
  const others = useBalances().data?.friends ?? [];
  const [open, setOpen] = useState(useSearchParams().get("invite") === "1");
  const [term, setTerm] = useState("");
  const t = term.trim().toLowerCase();
  const ids = new Set((q.data ?? []).map((f) => f.user.id));
  const all = [...(q.data ?? []).map((f) => ({ f, friend: true })), ...others.filter((o) => !ids.has(o.user.id)).map((f) => ({ f, friend: false }))];
  const list = all.filter(({ f }) => !t || f.user.name.toLowerCase().includes(t) || f.user.email.toLowerCase().includes(t));

  return (
    <>
      <PageHeader title="Friends" actions={<Button data-testid="add-friend-button" onClick={() => setOpen(true)}><UserPlus className="size-4" /> Add friend</Button>} />
      {all.length > 0 && (
        <label className="mb-5 flex h-11 max-w-md items-center gap-2 rounded-full border border-border bg-surface px-4 focus-within:ring-2 focus-within:ring-accent">
          <Search className="size-4 text-muted" />
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search friends" aria-label="Search friends" className="flex-1 bg-transparent outline-none placeholder:text-muted" />
        </label>
      )}
      {q.isPending ? <ListSkeleton /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : all.length === 0 ? (
        <EmptyState title="No friends yet." body="Add someone by email to start splitting." action={<Button onClick={() => setOpen(true)} arrow>Add a friend</Button>} />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {list.map(({ f, friend }) => <li key={f.user.id}><Row f={f} friend={friend} /></li>)}
          {list.length === 0 && <li className="px-4 py-6 text-center text-muted">No friends match “{term}”.</li>}
        </ul>
      )}
      {open && <AddFriendDialog onClose={() => setOpen(false)} />}
    </>
  );
}

"use client";
import { useFriends } from "@repo/api-client/react";
import Link from "next/link";
import { Search, UserPlus } from "lucide-react";
import { useState } from "react";
import { AddFriendDialog } from "../components/AddFriendDialog";
import { Avatar } from "../components/Avatar";
import { BalanceBadge } from "../components/BalanceBadge";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { ErrorState, ListSkeleton } from "../components/States";
import { Button } from "../components/ui/button";

export function FriendsView() {
  const q = useFriends();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const t = term.trim().toLowerCase();
  const list = (q.data ?? []).filter((f) => !t || f.user.name.toLowerCase().includes(t) || f.user.email.toLowerCase().includes(t));

  return (
    <>
      <PageHeader title="Friends" actions={<Button data-testid="add-friend-button" onClick={() => setOpen(true)}><UserPlus className="size-4" /> Add friend</Button>} />
      <label className="mb-5 flex h-11 max-w-md items-center gap-2 rounded-full border border-border bg-surface px-4 focus-within:ring-2 focus-within:ring-accent">
        <Search className="size-4 text-muted" />
        <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search friends" aria-label="Search friends" className="flex-1 bg-transparent outline-none placeholder:text-faint" />
      </label>
      {q.isPending ? <ListSkeleton /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.data.length === 0 ? (
        <EmptyState title="No friends yet." body="Add someone by email to start splitting." action={<Button onClick={() => setOpen(true)} arrow>Add a friend</Button>} />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {list.map((f) => (
            <li key={f.user.id}>
              <Link href={`/friends/${f.user.id}`} data-testid="friend-row" className="flex items-center gap-3 px-4 py-[14px] transition-colors hover:bg-bg-subtle">
                <Avatar user={f.user} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{f.user.name}</span>
                  <span className="block truncate text-[13px] text-muted">{f.user.email}{f.user.status === "invited" && " · invited"}</span>
                </span>
                <BalanceBadge balances={f.balances} />
              </Link>
            </li>
          ))}
          {list.length === 0 && <li className="px-4 py-6 text-center text-muted">No friends match “{term}”.</li>}
        </ul>
      )}
      {open && <AddFriendDialog onClose={() => setOpen(false)} />}
    </>
  );
}

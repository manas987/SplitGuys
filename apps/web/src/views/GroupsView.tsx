"use client";
// Group cards with avatar stacks + balance badges; All / Outstanding / Settled chips; New group dialog (?new=1 opens it).
import { useGroups } from "@repo/api-client/react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useState } from "react";
import { AvatarStack, GroupTile } from "../components/Avatar";
import { BalanceBadge } from "../components/BalanceBadge";
import { EmptyState } from "../components/EmptyState";
import { NewGroupDialog } from "../components/NewGroupDialog";
import { PageHeader } from "../components/PageHeader";
import { CardSkeleton, ErrorState } from "../components/States";
import { Button } from "../components/ui/button";
import { Chip } from "../components/ui/segmented";
import { useOnceParam } from "../lib/useQueryParam";

type Filter = "all" | "outstanding" | "settled";

export function GroupsView() {
  const q = useGroups();
  const [open, setOpen] = useState(useOnceParam("new"));
  const [filter, setFilter] = useState<Filter>("all");
  const outstanding = (b: { amountMinor: string }[]) => b.some((x) => x.amountMinor !== "0");
  const groups = (q.data ?? []).filter((g) => filter === "all" || (filter === "outstanding") === outstanding(g.myBalances));
  const empty = q.data?.length === 0;

  return (
    <>
      <PageHeader title="Groups" actions={!empty && <Button data-testid="new-group-button" onClick={() => setOpen(true)}><Plus className="size-4" /> New group</Button>} />
      {!empty && (
        <div className="no-scrollbar -mx-5 mb-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
          {(["all", "outstanding", "settled"] as const).map((f) => (
            <Chip key={f} active={filter === f} onClick={() => setFilter(f)} data-testid={`groups-filter-${f}`} className="capitalize">{f}</Chip>
          ))}
        </div>
      )}
      {q.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <CardSkeleton key={i} className="h-36" />)}</div>
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : empty ? (
        <EmptyState title="No groups yet" body="Add a trip, flat or couple and split costs inside it." action={<div className="flex flex-col items-center gap-3">
          <Button data-testid="new-group-button" onClick={() => setOpen(true)} arrow>Start a group</Button>
          <Link href="/import" data-testid="groups-empty-import" className="text-[14px] font-semibold underline-offset-4 hover:underline">Or import from Splitwise</Link>
        </div>} />
      ) : groups.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface px-6 py-10 text-center text-muted">No {filter} groups.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => (
            <li key={g.id}>
              <Link href={`/groups/${g.id}`} data-testid="group-card" className="flex h-full flex-col gap-4 rounded-lg border border-border bg-surface p-5 transition duration-150 hover:shadow-1">
                <div className="flex items-start gap-3">
                  <GroupTile type={g.type} size={56} cover={g.coverUrl} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px] font-semibold leading-[22px] tracking-[-0.01em]">{g.name}</p>
                    <p className="text-[13px] capitalize text-muted">{g.type} · {g.members.length} {g.members.length === 1 ? "member" : "members"}</p>
                  </div>
                </div>
                <div className="mt-auto flex items-center justify-between gap-3">
                  <BalanceBadge balances={g.myBalances} className="min-w-0 justify-start" />
                  <AvatarStack users={g.members} size={32} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {open && <NewGroupDialog open onClose={() => setOpen(false)} />}
    </>
  );
}

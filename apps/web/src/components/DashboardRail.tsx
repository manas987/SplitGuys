"use client";
// Dashboard right rail (≥lg, 320px): settle shortcuts + the five latest activity items.
import { activityText, relativeTime } from "@repo/core";
import { useActivity, useBalances, useGroups, useMe } from "@repo/api-client/react";
import Link from "next/link";
import { useQueryParams } from "../lib/useQueryParam";
import { Avatar } from "./Avatar";
import { MoneyText } from "./MoneyText";
import { Card, SectionLabel } from "./PageHeader";
import { Skeleton } from "./States";
import { Button } from "./ui/button";

export function DashboardRail() {
  const me = useMe().data;
  const activity = useActivity();
  const balances = useBalances().data;
  const myGroups = useGroups().data ?? [];
  const groupNames = new Map(myGroups.map((g) => [g.id, g.name]));
  const people = new Map(myGroups.flatMap((g) => g.members.map((m) => [m.id, m.name] as const))); // hunt #73
  const { set } = useQueryParams();
  const owing = (balances?.friends ?? []).filter((f) => f.balances.some((b) => BigInt(b.amountMinor) < 0n)).slice(0, 3);
  const recent = activity.data?.pages[0]?.items.slice(0, 5) ?? [];

  return (
    <aside className="hidden space-y-6 lg:block">
      {owing.length > 0 && (
        <Card className="p-5">
          <SectionLabel className="px-0">Settle up</SectionLabel>
          <ul className="space-y-3">
            {owing.map((f) => (
              <li key={f.user.id} className="flex items-center gap-3">
                <Avatar user={f.user} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{f.user.name}</span>
                  <span className="block text-[13px] font-semibold text-owe">
                    you owe{" "}
                    {f.balances.filter((b) => BigInt(b.amountMinor) < 0n).map((b, i) => (
                      <span key={b.currencyCode} className="whitespace-nowrap">
                        {i > 0 && " · "}
                        <MoneyText minor={b.amountMinor} currency={b.currencyCode} abs />
                      </span>
                    ))}
                  </span>
                </span>
                <Button size="sm" variant="secondary" onClick={() => set({ settle: "1", friendId: f.user.id })}>Settle</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card className="p-5">
        <div className="mb-2 flex items-baseline justify-between">
          <SectionLabel className="mb-0 px-0">Recent activity</SectionLabel>
          <Link href="/activity" className="text-[13px] font-semibold text-muted hover:text-text">See all</Link>
        </div>
        {activity.isPending || !me ? (
          <div className="space-y-3 pt-1"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-3/4" /></div>
        ) : activity.error && !activity.data ? (
          <p className="text-[14px] text-danger">Couldn&apos;t load recent activity.</p>
        ) : recent.length === 0 ? (
          <p className="text-[14px] text-muted">Nothing yet.</p>
        ) : (
          <ul className="space-y-3">
            {recent.map((a) => (
              <li key={a.id} className="flex gap-3">
                <Avatar user={a.actor} size={24} className="mt-0.5" />
                <span className="min-w-0 flex-1 text-[14px] leading-5">
                  {activityText(a, me.id, a.groupId ? groupNames.get(a.groupId) : undefined, (id) => people.get(id))}
                  <span className="block text-[12px] text-muted">{relativeTime(a.createdAt)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </aside>
  );
}

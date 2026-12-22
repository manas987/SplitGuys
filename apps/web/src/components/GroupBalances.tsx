"use client";
// Balances tab: member nets per currency + suggested debts (simplified or original) with Settle per row.
import { balanceTone, userMeta } from "@repo/core";
import type { GroupDetail } from "@repo/validator/responses";
import { ArrowRight } from "lucide-react";
import { cn } from "../lib/cn";
import { useQueryParams } from "../lib/useQueryParam";
import { Avatar } from "./Avatar";
import { toneText } from "./BalanceBadge";
import { MoneyText } from "./MoneyText";
import { SectionLabel } from "./PageHeader";
import { Button } from "./ui/button";

export function GroupBalances({ group, meId }: { group: GroupDetail; meId: string }) {
  const { set } = useQueryParams();
  const user = (id: string) => group.members.find((m) => m.id === id) ?? { id, name: "Former member" };
  const name = (id: string) => (id === meId ? "You" : user(id).name);
  const debts = group.simplifiedDebts; // the settleable list (pairwise or simplified, see core settleableDebts)

  return (
    <div data-testid="group-balances" className="space-y-8">
      <section>
        <SectionLabel>Members</SectionLabel>
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {group.members.map((m) => {
            const nets = group.memberBalances.find((b) => b.userId === m.id)?.balances.filter((b) => b.amountMinor !== "0") ?? [];
            return (
              <li key={m.id} className="flex items-center gap-3 px-4 py-[14px]">
                <Avatar user={m} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{name(m.id)}</span>
                  <span className="block truncate text-[13px] text-muted">{userMeta(m)}</span>
                </span>
                <span className="flex flex-col items-end gap-0.5 text-right">
                  {nets.length === 0 && <span className="text-[13px] text-muted">settled up</span>}
                  {nets.map((b) => {
                    const { tone } = balanceTone(b.amountMinor);
                    return (
                      <span key={b.currencyCode} data-testid={`group-balance-${m.id}-${b.currencyCode}`} data-minor={b.amountMinor} className={cn("text-[14px]", toneText[tone])}>
                        <span className="text-[12px]">{tone === "owed" ? "gets back " : "owes "}</span>
                        <MoneyText minor={b.amountMinor} currency={b.currencyCode} abs className="font-semibold" />
                      </span>
                    );
                  })}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <SectionLabel>{group.simplifyDebts ? "Suggested payments (simplified)" : "Suggested payments"}</SectionLabel>
        {debts.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface px-4 py-6 text-center text-muted">Everyone is settled up.</p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {debts.map((d) => (
              <li key={`${d.fromUserId}-${d.toUserId}-${d.currencyCode}`} data-testid="debt-row" data-from={d.fromUserId} data-to={d.toUserId} data-minor={d.amountMinor} data-currency={d.currencyCode} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                {/* Below sm the sentence gets its own line; amount + Settle wrap under it. */}
                <span className="hidden items-center gap-1.5 sm:flex" aria-hidden>
                  <Avatar user={user(d.fromUserId)} size={32} />
                  <ArrowRight className="size-4 text-muted" />
                  <Avatar user={user(d.toUserId)} size={32} />
                </span>
                <span className="min-w-0 basis-full text-[14px] sm:flex-1 sm:basis-auto sm:truncate">
                  <b className="font-semibold">{name(d.fromUserId)}</b> {d.fromUserId === meId ? "owe" : "owes"} <b className="font-semibold">{name(d.toUserId)}</b>
                </span>
                <MoneyText minor={d.amountMinor} currency={d.currencyCode} className="mr-auto font-semibold sm:mr-0" />
                {/* Only a debt I'm in: I can record what I paid or got, not a payment between two others. */}
                {d.fromUserId === meId || d.toUserId === meId ? (
                  <Button size="sm" variant="secondary" data-testid="debt-settle"
                    onClick={() => set({ settle: "1", groupId: group.id, from: d.fromUserId, to: d.toUserId, currency: d.currencyCode })}>
                    Settle
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

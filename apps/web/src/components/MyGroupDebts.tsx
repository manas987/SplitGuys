"use client";
// Group rail: only what I pay or get back in this group, and with whom, each with Settle.
// Uses simplified or recorded debts to match the group's setting, plus a one-line hint about it.
import type { GroupDetail } from "@repo/validator/responses";
import Link from "next/link";
import { useQueryParams } from "../lib/useQueryParam";
import { Avatar } from "./Avatar";
import { MoneyText } from "./MoneyText";
import { Card, SectionLabel } from "./PageHeader";
import { Button } from "./ui/button";

export function MyGroupDebts({ group: g, meId }: { group: GroupDetail; meId: string }) {
  const { set } = useQueryParams();
  const user = (id: string) => g.members.find((m) => m.id === id) ?? { id, name: "Former member" };
  const mine = (g.simplifyDebts ? g.simplifiedDebts : g.originalDebts).filter((d) => d.fromUserId === meId || d.toUserId === meId);
  return (
    <Card className="p-5">
      <SectionLabel className="px-0">Your balance</SectionLabel>
      {mine.length === 0 ? (
        <p className="text-[14px] text-muted">You&apos;re settled up in this group.</p>
      ) : (
        <ul className="space-y-3">
          {mine.map((d) => {
            const iOwe = d.fromUserId === meId;
            const other = user(iOwe ? d.toUserId : d.fromUserId);
            return (
              <li key={`${d.fromUserId}-${d.toUserId}-${d.currencyCode}`} data-testid="my-debt" className="flex items-center gap-3">
                <Avatar user={other} size={32} />
                <span className="min-w-0 flex-1 text-[14px] leading-5">
                  <span className="block truncate">{iOwe ? <>You owe <b className="font-semibold">{other.name}</b></> : <><b className="font-semibold">{other.name}</b> owes you</>}</span>
                  <MoneyText minor={d.amountMinor} currency={d.currencyCode} className={`font-semibold ${iOwe ? "text-owe" : "text-owed"}`} />
                </span>
                <Button size="sm" variant="secondary" data-testid="my-debt-settle"
                  onClick={() => set({ settle: "1", groupId: g.id, from: d.fromUserId, to: d.toUserId, currency: d.currencyCode, amount: d.amountMinor })}>
                  Settle
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 border-t border-border pt-3 text-[13px] text-muted">
        {g.simplifyDebts ? "Debts are simplified to the fewest payments. " : "Want fewer payments? Turn on Simplify debts in "}
        <Link href={`/groups/${g.id}/settings`} className="font-semibold text-text underline-offset-4 hover:underline">{g.simplifyDebts ? "Change in settings" : "group settings"}</Link>
        {g.simplifyDebts ? "." : "."}
      </p>
    </Card>
  );
}

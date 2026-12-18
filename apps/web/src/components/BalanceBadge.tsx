// A balance is always number + words, never color alone.
import { balanceTone, nonZero, type Tone } from "@repo/core";
import type { Money } from "@repo/validator/responses";
import { cn } from "../lib/cn";
import { MoneyText } from "./MoneyText";

const BADGE: Record<Tone, string> = {
  owed: "bg-owed-bg text-owed",
  owe: "bg-owe-bg text-owe",
  settled: "bg-bg-subtle text-settled",
};
/** Text colour per tone (GroupBalances). */
export const toneText: Record<Tone, string> = { owed: "text-owed", owe: "text-owe", settled: "text-settled" };

export function BalanceBadge({ balances, className }: { balances: Money[]; className?: string }) {
  const list = nonZero(balances);
  const pill = "inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold";
  if (list.length === 0)
    return <span data-tone="settled" className={cn(pill, BADGE.settled, className)}>settled up</span>;
  // Same direction in several currencies reads as one pill: "you owe ₹603.00 · $7.50".
  const groups = new Map<Tone, Money[]>();
  for (const b of list) {
    const { tone } = balanceTone(b.amountMinor);
    groups.set(tone, [...(groups.get(tone) ?? []), b]);
  }
  return (
    <span className={cn("inline-flex flex-wrap justify-end gap-1", className)}>
      {[...groups].map(([tone, items]) => (
        <span key={tone} data-tone={tone} className={cn(pill, BADGE[tone])}>
          {balanceTone(items[0]!.amountMinor).word}{" "}
          {items.map((b, i) => (
            <span key={b.currencyCode} data-minor={b.amountMinor}>
              {i > 0 && " · "}
              <MoneyText minor={b.amountMinor} currency={b.currencyCode} abs />
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}


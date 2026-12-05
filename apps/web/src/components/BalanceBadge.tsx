// A balance is always number + words, never color alone (design-system §2.1).
import type { Money } from "@repo/validator/responses";
import { balanceTone, type Tone } from "../lib/format";
import { cn } from "../lib/cn";
import { MoneyText } from "./MoneyText";

const nonZero = (balances: Money[]) => balances.filter((b) => BigInt(b.amountMinor) !== 0n);

const BADGE: Record<Tone, string> = {
  owed: "bg-owed-bg text-owed",
  owe: "bg-owe-bg text-owe",
  settled: "bg-bg-subtle text-settled",
};
const TEXT: Record<Tone, string> = { owed: "text-owed", owe: "text-owe", settled: "text-settled" };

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

/** Trailing list stack: micro label over a strong amount, one per currency. */
export function BalanceAmount({ balances, className }: { balances: Money[]; className?: string }) {
  const list = nonZero(balances);
  if (list.length === 0) return <span className={cn("text-[13px] text-muted", className)}>settled up</span>;
  return (
    <span className={cn("flex flex-col items-end gap-1 text-right", className)}>
      {list.map((b) => {
        const { tone, word } = balanceTone(b.amountMinor);
        return (
          <span key={b.currencyCode} data-tone={tone} data-minor={b.amountMinor} className={cn("flex flex-col items-end", TEXT[tone])}>
            <span className="micro">{word}</span>
            <MoneyText minor={b.amountMinor} currency={b.currencyCode} abs className="font-semibold" />
          </span>
        );
      })}
    </span>
  );
}

export const toneText = TEXT;

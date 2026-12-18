// The workhorse row: [date block] [category tile] [title / meta] [you lent / you borrowed / settled (payments)].
import { formatMoney } from "@repo/core";
import type { Expense } from "@repo/validator/responses";
import { dateBlock } from "../lib/format";
import { Loader2 } from "lucide-react";
import { cn } from "../lib/cn";
import { CategoryTile } from "./CategoryTile";
import { MoneyText } from "./MoneyText";

/** `saving`: not on the server yet (spinner). `failed`: the server rejected it (reason shown; click retries). */
type Props = { expense: Expense; meId: string; onOpen?: (id: string) => void; groupName?: string; saving?: boolean; failed?: string };

/** [who paid, amount], rendered as one run ("Alice paid $90.00"). */
function meta(e: Expense, meId: string): [string, string] {
  const name = (id: string) => (id === meId ? "You" : (e.users.find((u) => u.id === id)?.name ?? "Someone"));
  const total = formatMoney(e.amountMinor, e.currencyCode);
  const payers = e.shares.filter((s) => BigInt(s.paidMinor) > 0n);
  if (e.isPayment) {
    const to = e.shares.find((s) => BigInt(s.owedMinor) > 0n);
    const toName = to ? (e.users.find((u) => u.id === to.userId)?.name ?? "someone") : "someone";
    return [`${payers[0] ? name(payers[0].userId) : "Someone"} paid ${toName}`, total];
  }
  if (payers.length > 1) return [`${payers.length} people paid`, total];
  return [`${payers[0] ? name(payers[0].userId) : "Someone"} paid`, total];
}

export function ExpenseRow({ expense: e, meId, onOpen, groupName, saving, failed }: Props) {
  const { month, day } = dateBlock(e.date);
  const [who, total] = meta(e, meId);
  const net = BigInt(e.myNetMinor);
  const involved = e.shares.some((s) => s.userId === meId);
  const deleted = e.deletedAt !== null;
  return (
    <button
      type="button"
      data-testid={`expense-row-${e.description}`}
      data-deleted={deleted ? "true" : undefined}
      data-saving={saving || failed ? "true" : undefined}
      title={failed ? `Couldn't save: ${failed}. Click to try again.` : undefined}
      onClick={onOpen && (() => onOpen(e.id))}
      className={cn(
        "flex w-full items-center gap-2.5 px-4 py-[14px] sm:gap-3 text-left transition-colors duration-150 hover:bg-bg-subtle",
        e.isPayment && "bg-bg/40",
        deleted && "opacity-60",
      )}
    >
      <span className="flex w-8 shrink-0 flex-col items-center text-muted sm:w-9">
        <span className="micro">{month}</span>
        <span className="text-[17px] font-semibold leading-[22px] text-text">{day}</span>
      </span>
      <CategoryTile category={e.category} payment={e.isPayment} />
      <span className="min-w-0 flex-1">
        <span className={cn("flex items-center gap-2 truncate font-semibold", e.isPayment && "font-normal text-muted", deleted && "line-through")}>
          <span className="truncate">{e.description}</span>
          {deleted && <span className="micro rounded-full bg-bg-subtle px-2 py-0.5 text-muted no-underline">Deleted</span>}
        </span>
        {/* One text run: up to two lines on phones, one line with a trailing ellipsis from sm up. */}
        <span className="line-clamp-2 text-[13px] leading-[18px] text-muted sm:line-clamp-1">
          {who} <span className="tabular-nums">{total}</span>
          {groupName && <span className="hidden sm:inline"> · {groupName}</span>}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end text-right">
        {e.isPayment && involved && net !== 0n ? (
          <>
            <span className="micro text-[10px]! tracking-[0.04em]! text-muted sm:text-[11px]! sm:tracking-[0.06em]!">settled</span>
            <MoneyText minor={net} currency={e.currencyCode} abs className="font-semibold text-muted" />
          </>
        ) : !involved || net === 0n ? (
          <span className="w-14 text-[12px] leading-4 text-muted sm:w-auto sm:text-[13px]">{involved ? "no balance" : "not involved"}</span>
        ) : (
          <>
            <span className={cn("micro text-[10px]! tracking-[0.04em]! sm:text-[11px]! sm:tracking-[0.06em]!", net > 0n ? "text-owed" : "text-owe")}>{net > 0n ? "you lent" : "you borrowed"}</span>
            <MoneyText minor={net} currency={e.currencyCode} abs className={cn("font-semibold", net > 0n ? "text-owed" : "text-owe")} />
          </>
        )}
        {saving && (
          <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
            <Loader2 aria-hidden className="size-3 animate-spin" /> Saving
          </span>
        )}
        {failed && <span className="mt-0.5 text-[11px] text-owe">Couldn&apos;t save</span>}
      </span>
    </button>
  );
}

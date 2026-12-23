"use client";
// ?settle=1&groupId|friendId[&from&to&currency] → record a payment. from/to/currency only pick which live
// debt starts selected: the amount owed (and the cap) always come from current balances, never the URL.
import { onlineManager } from "@tanstack/react-query";
import { useBalances, useCreatePayment, useMe, usePendingWrites } from "@repo/api-client/react";
import { countPending, debtKey, formatMoney, friendSettleDebts, type GroupDebt, groupSettleDebts, mineFirst, minusPending, sanitizeAmountInput, selectDebt, settleAmount, todayIso, toDecimalString } from "@repo/core";
import type { PublicUser } from "@repo/validator/responses";
import { ArrowRight, Calendar, Check } from "lucide-react";
import { useState } from "react";
import { dateChipLabel } from "../lib/composer";
import { DatePicker } from "./ui/date-picker";
import { toast } from "../lib/toast";
import { useFriendMaybe, useGroupMaybe } from "../lib/queries";
import { cn } from "../lib/cn";
import { Avatar } from "./Avatar";
import { MoneyText } from "./MoneyText";
import { EmptyState } from "./EmptyState";
import { ErrorState, Skeleton } from "./States";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

type Props = {
  onClose: () => void;
  groupId?: string | null;
  friendId?: string | null;
  preset?: { from: string; to: string; currency: string } | null;
};

const abs = (s: string) => (s.startsWith("-") ? s.slice(1) : s);

export function SettleUpModal({ onClose, groupId, friendId, preset }: Props) {
  const me = useMe().data;
  const group = useGroupMaybe(groupId);
  // From the dashboard (no group or friend yet) you pick a friend first: their debts live in groups.
  const [chosen, setChosen] = useState<string | null>(null);
  const fid = friendId ?? chosen;
  const friend = useFriendMaybe(fid);
  const balances = useBalances();
  const pay = useCreatePayment();
  // The selected debt by identity: live sync can add, reorder or settle debts while this is open.
  const [picked, setPicked] = useState<string | null>(null);
  const [paymentId] = useState(() => crypto.randomUUID()); // one id per dialog: a double click can't pay twice
  const [saved, setSaved] = useState(false);
  const [amount, setAmount] = useState<string | null>(null);
  const [date, setDate] = useState(todayIso());

  const users = new Map<string, PublicUser>();
  group.data?.members.forEach((u) => users.set(u.id, u));
  if (friend.data) users.set(friend.data.user.id, friend.data.user);
  balances.data?.friends.forEach((f) => users.set(f.user.id, f.user));
  if (me) users.set(me.id, { id: me.id, name: me.name, status: me.status });

  // Still sending: off their debt (hunt #6), unless the server already has it: `recorded` comes in the same
  // response as the debts, which include it (B-116).
  const queued = usePendingWrites().filter((w) => w.kind === "payment");
  const owed: GroupDebt[] = !me ? [] : group.data ? groupSettleDebts(group.data, me.id)
    : friend.data ? mineFirst(friendSettleDebts(friend.data.user.id, me.id, friend.data.groups), me.id) : [];
  const recorded = (group.data ?? friend.data)?.recordedPaymentIds;
  const options = minusPending(owed, queued, recorded);
  const sending = countPending(owed, queued, recorded); // only the ones taken off here
  const loading = !me || (groupId && !group.data) || (fid && !friend.data) || (!groupId && !fid && !balances.data);
  // A failed load with nothing cached: an error with retry, not an endless skeleton (hunt #24).
  const failed = groupId ? !group.data && group.error : fid ? !friend.data && friend.error : !balances.data && balances.error;
  const retry = () => void (groupId ? group.refetch() : fid ? friend.refetch() : balances.refetch());
  const where = (o: GroupDebt) => (fid ? ` · ${friend.data?.groups.find((g) => g.groupId === o.groupId)?.groupName ?? "Non-group"}` : "");
  const friendsToPick = !groupId && !fid ? (balances.data?.friends ?? []).filter((f) => f.balances.some((b) => BigInt(b.amountMinor) !== 0n)) : [];
  const sel = selectDebt(options, picked, preset && { ...preset, groupId });
  // Pin the first selection, so a debt paid off meanwhile never turns into a payment to someone else.
  if (!loading && sel.debt && picked !== sel.key) setPicked(sel.key);
  const opt = loading ? null : sel.debt;
  const gone = !loading && sel.gone;
  const value = amount ?? (opt ? toDecimalString(BigInt(opt.amountMinor), opt.currencyCode) : "");
  const name = (id: string) => (id === me?.id ? "You" : (users.get(id)?.name ?? "Someone"));

  // Partial payments are fine; more than is owed (an advance) is not.
  const check = opt ? settleAmount(value, BigInt(opt.amountMinor), opt.currencyCode) : null;

  const list = (
    <ul role="radiogroup" aria-label="Which debt" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
      {options.map((o) => { const on = o === opt; return (
        <li key={debtKey(o)}>
          <button type="button" role="radio" aria-checked={on} onClick={() => (setPicked(debtKey(o)), setAmount(null))} className={cn("flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-bg-subtle", on && "bg-bg-subtle")}>
            <span className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-full border-2", on ? "border-ink bg-ink text-on-ink" : "border-border-strong")}>
              {on && <Check className="size-3" strokeWidth={3} />}
            </span>
            <span className="min-w-0 flex-1 break-words text-[14px]"><b className="font-semibold">{name(o.fromUserId)}</b> → <b className="font-semibold">{name(o.toUserId)}</b> <span className="text-muted">· {o.currencyCode}{where(o)}</span></span>
            <MoneyText minor={o.amountMinor} currency={o.currencyCode} className={cn("font-semibold", o.fromUserId === me?.id ? "text-owe" : "text-owed")} />
          </button>
        </li>
      ); })}
    </ul>
  );

  function save() {
    if (!opt || !check?.ok || saved) return;
    setSaved(true);
    pay.fire({ id: paymentId, groupId: opt.groupId, fromUserId: opt.fromUserId, toUserId: opt.toUserId, amountMinor: String(check.minor), currencyCode: opt.currencyCode, date });
    toast(onlineManager.isOnline() ? `Payment recorded · ${name(opt.fromUserId)} → ${name(opt.toUserId)}` : "Payment saved offline. It syncs when you're back online.");
    onClose();
  }

  return (
    <Dialog open onClose={onClose} title="Settle up" width={560} testId="settle-modal">
      {/* Says why an amount is lower than the balance shown elsewhere (review) */}
      {sending ? <p data-testid="settle-syncing" className="px-6 pb-3 text-[13px] text-muted">Counting {sending} payment{sending > 1 ? "s" : ""} still waiting to sync.</p> : null}
      {failed ? (
        <div className="p-6"><ErrorState error={failed} onRetry={retry} /></div>
      ) : loading ? (
        <div className="space-y-3 p-6"><Skeleton className="h-14 w-full" /><Skeleton className="h-40 w-full rounded-xl" /></div>
      ) : friendsToPick.length ? (
        <ul aria-label="Who to settle with" className="mx-6 mb-6 divide-y divide-border overflow-hidden rounded-lg border border-border">
          {friendsToPick.map((f) => (
            <li key={f.user.id}>
              <button type="button" data-testid="settle-friend" onClick={() => setChosen(f.user.id)} className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-bg-subtle">
                <Avatar user={f.user} size={32} />
                <span className="flex-1 text-[14px] font-semibold">{f.user.name}</span>
                {f.balances.filter((b) => BigInt(b.amountMinor) !== 0n).map((b) => (
                  <MoneyText key={b.currencyCode} minor={abs(b.amountMinor)} currency={b.currencyCode} className={cn("font-semibold", BigInt(b.amountMinor) > 0n ? "text-owed" : "text-owe")} />
                ))}
              </button>
            </li>
          ))}
        </ul>
      ) : gone ? (
        <div className="space-y-4 px-6 pb-6 pt-2">
          <p role="alert" data-testid="settle-gone" className="text-[14px]">That balance is already settled.</p>
          {options.length ? list : <div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>}
        </div>
      ) : !opt ? (
        <EmptyState title="You're all settled up" body="Nothing to pay back here." className="border-0 py-6" action={<Button onClick={onClose}>Done</Button>} />
      ) : (
        <div className="space-y-5 px-6 pb-6 pt-2">
          {options.length > 1 && list}
          <div className="rounded-xl border border-border bg-surface p-5 shadow-2">
            <div className="flex items-center justify-center gap-4">
              <span className="flex min-w-0 flex-1 flex-col items-center gap-1.5"><Avatar user={users.get(opt.fromUserId) ?? { id: opt.fromUserId, name: "?" }} size={56} /><span className="max-w-full truncate text-[13px] font-semibold">{name(opt.fromUserId)}</span></span>
              <ArrowRight className="size-5 text-muted" />
              <span className="flex min-w-0 flex-1 flex-col items-center gap-1.5"><Avatar user={users.get(opt.toUserId) ?? { id: opt.toUserId, name: "?" }} size={56} /><span className="max-w-full truncate text-[13px] font-semibold">{name(opt.toUserId)}</span></span>
            </div>
            <p className="micro mt-5 text-center text-muted">{opt.fromUserId === me?.id ? "You send" : `${name(opt.fromUserId)} sends`}</p>
            {/* Pill + amount centered as one unit; the input sizes to its content. */}
            <div className="mt-1 flex justify-center">
              <span className="inline-flex items-center gap-3">
                <span className="rounded-full border border-border px-3 py-1 text-[13px] font-semibold">{opt.currencyCode}</span>
                <input data-testid="settle-amount" inputMode="decimal" aria-label="Amount" value={value} onChange={(e) => setAmount(sanitizeAmountInput(e.target.value, value, opt?.currencyCode))}
                  style={{ width: `${Math.max(value.length, 4) + 0.5}ch` }} className="min-w-0 max-w-[60vw] bg-transparent font-display text-[40px] leading-[44px] tabular-nums outline-none" />
              </span>
            </div>
            {check && !check.ok && value.trim() ? (
              <p role="alert" data-testid="settle-amount-error" className="mt-2 text-center text-[13px] text-danger">{check.error}</p>
            ) : check?.ok && check.rest > 0n ? (
              <p data-testid="settle-rest" className="mt-2 text-center text-[13px] text-muted">{formatMoney(check.rest, opt.currencyCode)} still owed after this</p>
            ) : null}
            <div className="mt-4 flex justify-center">
              <DatePicker aria-label="Date" data-testid="settle-date" value={date} onChange={setDate}
                className="inline-flex items-center gap-2 rounded-full border border-border px-3.5 py-1.5 text-[13px] font-semibold transition hover:border-border-strong hover:bg-bg-subtle">
                <Calendar className="size-4 text-muted" /> {dateChipLabel(date, todayIso())}
              </DatePicker>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button data-testid="settle-save" arrow disabled={!check?.ok || saved} onClick={save}>Record payment</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

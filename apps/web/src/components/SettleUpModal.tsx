"use client";
// ?settle=1&groupId|friendId[&from&to&currency&amount] → record a payment.
import { isApiError } from "@repo/api-client";
import { useBalances, useCreatePayment, useMe } from "@repo/api-client/react";
import { parseMoney, toDecimalString } from "@repo/core";
import type { PublicUser } from "@repo/validator/responses";
import { ArrowRight, Check } from "lucide-react";
import { useState } from "react";
import { todayIso } from "../lib/format";
import { toast } from "../lib/toast";
import { useFriendMaybe, useGroupMaybe } from "../lib/queries";
import { cn } from "../lib/cn";
import { Avatar } from "./Avatar";
import { MoneyText } from "./MoneyText";
import { EmptyState } from "./EmptyState";
import { Skeleton } from "./States";
import { Button } from "./ui/button";
import { FormError } from "./ui/field";
import { Dialog } from "./ui/dialog";

type Option = { from: string; to: string; currency: string; amountMinor: string; groupId: string | null };
type Props = {
  onClose: () => void;
  groupId?: string | null;
  friendId?: string | null;
  preset?: { from: string; to: string; currency: string; amount: string } | null;
};

const abs = (s: string) => (s.startsWith("-") ? s.slice(1) : s);

export function SettleUpModal({ onClose, groupId, friendId, preset }: Props) {
  const me = useMe().data;
  const group = useGroupMaybe(groupId);
  const friend = useFriendMaybe(friendId);
  const balances = useBalances();
  const pay = useCreatePayment();
  const [picked, setPicked] = useState(0);
  const [amount, setAmount] = useState<string | null>(null);
  const [date, setDate] = useState(todayIso());
  const [error, setError] = useState<string | null>(null);

  const users = new Map<string, PublicUser>();
  group.data?.members.forEach((u) => users.set(u.id, u));
  if (friend.data) users.set(friend.data.user.id, friend.data.user);
  balances.data?.friends.forEach((f) => users.set(f.user.id, f.user));
  if (me) users.set(me.id, { id: me.id, name: me.name, email: me.email, status: me.status });

  let options: Option[] = [];
  const loading = !me || (groupId && !group.data) || (friendId && !friend.data) || (!groupId && !friendId && !balances.data);
  if (me && preset) options = [{ ...preset, amountMinor: preset.amount, groupId: groupId ?? null }];
  else if (me && group.data) {
    const g = group.data;
    options = (g.simplifyDebts ? g.simplifiedDebts : g.originalDebts)
      .filter((d) => d.fromUserId === me.id || d.toUserId === me.id)
      .map((d) => ({ from: d.fromUserId, to: d.toUserId, currency: d.currencyCode, amountMinor: d.amountMinor, groupId: g.id }));
  } else if (me) {
    const friends = friend.data ? [friend.data] : (balances.data?.friends ?? []);
    options = friends.flatMap((f) =>
      f.balances
        .filter((b) => BigInt(b.amountMinor) !== 0n)
        .map((b) => {
          const theyOwe = BigInt(b.amountMinor) > 0n;
          return { from: theyOwe ? f.user.id : me.id, to: theyOwe ? me.id : f.user.id, currency: b.currencyCode, amountMinor: abs(b.amountMinor), groupId: null };
        }),
    );
    options.sort((a, b) => Number(b.from === me.id) - Number(a.from === me.id)); // ones I owe first
  }
  const opt = options[Math.min(picked, options.length - 1)];
  const value = amount ?? (opt ? toDecimalString(BigInt(opt.amountMinor), opt.currency) : "");
  const name = (id: string) => (id === me?.id ? "You" : (users.get(id)?.name ?? "Someone"));

  let minor: bigint | null = null;
  try {
    minor = opt ? parseMoney(value.trim(), opt.currency) : null;
  } catch {
    minor = null;
  }

  async function save() {
    if (!opt || !minor || minor <= 0n) return;
    setError(null);
    try {
      const saved = await pay.mutateAsync({ groupId: opt.groupId, fromUserId: opt.from, toUserId: opt.to, amountMinor: String(minor), currencyCode: opt.currency, date });
      toast(saved ? `Payment recorded · ${name(opt.from)} → ${name(opt.to)}` : "Payment saved offline. It syncs when you're back online.");
      onClose();
    } catch (e) {
      setError(isApiError(e) ? e.message : "Couldn't reach the server. Try again.");
    }
  }

  return (
    <Dialog open onClose={onClose} title="Settle up" width={560} testId="settle-modal">
      {loading ? (
        <div className="space-y-3 p-6"><Skeleton className="h-14 w-full" /><Skeleton className="h-40 w-full rounded-xl" /></div>
      ) : !opt ? (
        <EmptyState title="You're all settled up" body="Nothing to pay back here." className="border-0 py-6" action={<Button onClick={onClose}>Done</Button>} />
      ) : (
        <div className="space-y-5 px-6 pb-6 pt-2">
          {options.length > 1 && (
            <ul role="radiogroup" aria-label="Which debt" className="divide-y divide-border overflow-hidden rounded-lg border border-border">
              {options.map((o, i) => (
                <li key={`${o.from}-${o.to}-${o.currency}`}>
                  <button type="button" role="radio" aria-checked={i === picked} onClick={() => (setPicked(i), setAmount(null))} className={cn("flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-bg-subtle", i === picked && "bg-bg-subtle")}>
                    <span className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-full border-2", i === picked ? "border-ink bg-ink text-on-ink" : "border-border-strong")}>
                      {i === picked && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    <span className="flex-1 text-[14px]"><b className="font-semibold">{name(o.from)}</b> → <b className="font-semibold">{name(o.to)}</b> <span className="text-muted">· {o.currency}</span></span>
                    <MoneyText minor={o.amountMinor} currency={o.currency} className={cn("font-semibold", o.from === me?.id ? "text-owe" : "text-owed")} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="rounded-xl border border-border bg-surface p-5 shadow-2">
            <div className="flex items-center justify-center gap-4">
              <span className="flex flex-col items-center gap-1.5"><Avatar user={users.get(opt.from) ?? { id: opt.from, name: "?" }} size={56} /><span className="text-[13px] font-semibold">{name(opt.from)}</span></span>
              <ArrowRight className="size-5 text-muted" />
              <span className="flex flex-col items-center gap-1.5"><Avatar user={users.get(opt.to) ?? { id: opt.to, name: "?" }} size={56} /><span className="text-[13px] font-semibold">{name(opt.to)}</span></span>
            </div>
            <p className="micro mt-5 text-center text-muted">{opt.from === me?.id ? "You send" : `${name(opt.from)} sends`}</p>
            {/* Pill + amount centered as one unit; the input sizes to its content. */}
            <div className="mt-1 flex justify-center">
              <span className="inline-flex items-center gap-3">
                <span className="rounded-full border border-border px-3 py-1 text-[13px] font-semibold">{opt.currency}</span>
                <input data-testid="settle-amount" inputMode="decimal" aria-label="Amount" value={value} onChange={(e) => setAmount(e.target.value)}
                  style={{ width: `${Math.max(value.length, 4) + 0.5}ch` }} className="min-w-0 max-w-[60vw] bg-transparent font-display text-[40px] leading-[44px] tabular-nums outline-none" />
              </span>
            </div>
            <label className="mx-auto mt-4 flex w-fit items-center gap-2 rounded-full border border-border px-3.5 py-1.5 text-[13px] font-semibold">
              Date <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="bg-transparent outline-none" />
            </label>
          </div>
          <FormError>{error}</FormError>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button data-testid="settle-save" arrow disabled={!minor || minor <= 0n} loading={pay.isPending} onClick={save}>Record payment</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

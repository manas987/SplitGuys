// Single payer (native select, default me) or multiple payers with a running "left" footer.
// Switching to multiple hands the full amount to the current payer, so the form never goes blank.
import { amountTyped } from "../lib/format";
import { formatMoney } from "@repo/core";
import type { PublicUser } from "@repo/validator/responses";
import { Check } from "lucide-react";
import { isPayerError, toggleMultiPayer } from "../lib/composer";
import { buildExpense, payersLeft, type SplitForm } from "../lib/splitForm";
import { cn } from "../lib/cn";
import { Avatar } from "./Avatar";
import { Select } from "./ui/field";
import { Chip } from "./ui/segmented";

type Props = { form: SplitForm; members: PublicUser[]; meId: string; onChange: (f: SplitForm) => void };

export function PayerPicker({ form, members, meId, onChange }: Props) {
  const multi = form.payerIds.length > 1;
  const name = (u: PublicUser) => (u.id === meId ? "you" : u.name);
  const left = multi ? payersLeft(form) : null;
  const r = buildExpense({ ...form, description: form.description || "-" });
  const payerError = !r.ok && isPayerError(r.code) && left === 0n ? r.error : null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[15px]">
        <span className="text-muted">Paid by</span>
        {!multi && (
          <Select pill data-testid="payer-select" aria-label="Paid by" value={form.payerIds[0]} onChange={(e) => onChange({ ...form, payerIds: [e.target.value], payerAmounts: {} })}>
            {members.map((m) => <option key={m.id} value={m.id}>{name(m)}</option>)}
          </Select>
        )}
        {members.length > 1 && (
          <Chip data-testid="payer-multi-toggle" active={multi} onClick={() => onChange(toggleMultiPayer(form, members.map((m) => m.id), meId))}>
            {multi ? "Single payer" : "Multiple people"}
          </Chip>
        )}
      </div>
      {multi && (
        <div className="rounded-lg border border-border bg-surface">
          <ul className="divide-y divide-border">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                <Avatar user={m} size={32} />
                <span className="min-w-0 flex-1 truncate font-semibold">{m.id === meId ? "You" : m.name}</span>
                <input
                  data-testid={`payer-amount-${m.id}`}
                  inputMode="decimal"
                  placeholder="0.00"
                  aria-label={`${m.name} paid`}
                  value={form.payerAmounts[m.id] ?? ""}
                  onChange={(e) => onChange({ ...form, payerAmounts: { ...form.payerAmounts, [m.id]: amountTyped(e.target.value) } })}
                  spellCheck={false}
                  autoComplete="off"
                  className="h-10 w-24 rounded-md bg-bg-subtle px-3 text-right tabular-nums outline-none focus:bg-surface focus:ring-2 focus:ring-accent sm:w-28"
                />
              </li>
            ))}
          </ul>
          {left !== null && (
            <p className={cn("flex items-center gap-1 border-t border-border px-3 py-2 text-[13px] font-semibold", left === 0n ? "text-owed" : "text-owe")}>
              {left === 0n ? <><Check className="size-4" /> Payers cover the total</> : `${formatMoney(left < 0n ? -left : left, form.currencyCode)} ${left < 0n ? "over" : "left"}`}
            </p>
          )}
          {payerError && <p role="alert" className="border-t border-border px-3 py-2 text-[13px] font-semibold text-danger">{payerError}</p>}
        </div>
      )}
    </div>
  );
}

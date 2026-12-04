// Single payer (native select, default me) or multiple payers with a running "left" footer.
import { formatMoney } from "@repo/core";
import type { PublicUser } from "@repo/validator/responses";
import { payersLeft, type SplitForm } from "../lib/splitForm";
import { cn } from "../lib/cn";
import { Avatar } from "./Avatar";

type Props = { form: SplitForm; members: PublicUser[]; meId: string; onChange: (f: SplitForm) => void };

export function PayerPicker({ form, members, meId, onChange }: Props) {
  const multi = form.payerIds.length > 1;
  const name = (u: PublicUser) => (u.id === meId ? "you" : u.name);
  const left = multi ? payersLeft(form) : null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[15px]">
        <span className="text-muted">Paid by</span>
        {!multi && (
          <select
            data-testid="payer-select"
            aria-label="Paid by"
            value={form.payerIds[0]}
            onChange={(e) => onChange({ ...form, payerIds: [e.target.value], payerAmounts: {} })}
            className="h-9 rounded-full border border-border bg-surface px-3.5 text-[13px] font-semibold outline-none focus:ring-2 focus:ring-accent"
          >
            {members.map((m) => <option key={m.id} value={m.id}>{name(m)}</option>)}
          </select>
        )}
        <button
          type="button"
          data-testid="payer-multi-toggle"
          aria-pressed={multi}
          onClick={() => onChange({ ...form, payerIds: multi ? [meId] : members.map((m) => m.id), payerAmounts: {} })}
          className={cn("h-9 rounded-full border px-3.5 text-[13px] font-semibold transition", multi ? "border-ink bg-ink text-on-ink" : "border-border bg-surface hover:bg-bg-subtle")}
        >
          Multiple people
        </button>
      </div>
      {multi && (
        <div className="rounded-lg border border-border bg-surface">
          <ul className="divide-y divide-border">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                <Avatar user={m} size={32} />
                <span className="flex-1 truncate font-semibold">{m.id === meId ? "You" : m.name}</span>
                <input
                  data-testid={`payer-amount-${m.id}`}
                  inputMode="decimal"
                  placeholder="0.00"
                  aria-label={`${m.name} paid`}
                  value={form.payerAmounts[m.id] ?? ""}
                  onChange={(e) => onChange({ ...form, payerAmounts: { ...form.payerAmounts, [m.id]: e.target.value } })}
                  className="h-9 w-28 rounded-md bg-bg-subtle px-3 text-right tabular-nums outline-none focus:bg-surface focus:ring-2 focus:ring-accent"
                />
              </li>
            ))}
          </ul>
          {left !== null && (
            <p className={cn("border-t border-border px-3 py-2 text-[13px] font-semibold", left === 0n ? "text-owed" : left < 0n ? "text-owe" : "text-muted")}>
              {left === 0n ? "Payers cover the total" : `${formatMoney(left < 0n ? -left : left, form.currencyCode)} ${left < 0n ? "over" : "left"}`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// Single payer (native select, default me). Only imported expenses have several; they keep them until money changes.
import { type ExpenseForm, hasKeptPayers } from "@repo/core";
import type { PublicUser } from "@repo/validator/responses";
import { Select } from "./ui/field";

type Props = { form: ExpenseForm; members: PublicUser[]; meId: string; onChange: (f: ExpenseForm) => void };

export function PayerPicker({ form, members, meId, onChange }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[15px]">
      <span className="text-muted">Paid by</span>
      <Select pill data-testid="payer-select" aria-label="Paid by" value={form.payer} onChange={(e) => onChange({ ...form, payer: e.target.value })}>
        {members.map((m) => <option key={m.id} value={m.id}>{m.id === meId ? "you" : m.name}</option>)}
      </Select>
      {form.kept && (
        <p data-testid="several-payers" className="w-full text-[13px] text-muted">
          {hasKeptPayers(form) ? "Several people paid this. Changing the amount, payer or split makes it one payer." : "Saving makes this a one-payer expense."}
        </p>
      )}
    </div>
  );
}

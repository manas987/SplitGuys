// Split modes with a live preview from core's computeShares. Disabling Save is the parent's job (buildExpense).
// Equal/adjustment rows are include toggles (the whole row is the tap target); exact/percent/shares list
// everyone and a 0 leaves a person out.
import { buildExpenseInput, type ExpenseForm, formatMoney, leftover, previewShares, sanitizeAmountInput, type SplitType, switchSplit } from "@repo/core";
import type { PublicUser } from "@repo/validator/responses";
import { Check } from "lucide-react";
import { usesToggles } from "../lib/composer";
import { cn } from "../lib/cn";
import { Avatar } from "./Avatar";
import { Segmented } from "./ui/segmented";

type Props = { form: ExpenseForm; members: PublicUser[]; onChange: (f: ExpenseForm) => void; meId?: string };

// Symbols below sm so all five fit at 390px; words on wider screens, full name in aria-label.
const MODES: { value: SplitType; word: string; symbol: string; title: string }[] = [
  { value: "equal", word: "Equally", symbol: "=", title: "Split equally" },
  { value: "exact", word: "Exact", symbol: "1.23", title: "Exact amounts" },
  { value: "percent", word: "Percent", symbol: "%", title: "Percentages" },
  { value: "shares", word: "Shares", symbol: "⅟", title: "Shares" },
  { value: "adjustment", word: "Adjust", symbol: "±", title: "Adjustments" },
];
const OPTIONS = MODES.map((m) => ({
  value: m.value,
  title: m.title,
  label: <><span className="sm:hidden">{m.symbol}</span><span className="hidden sm:inline">{m.word}</span></>,
}));
const SUFFIX: Partial<Record<SplitType, string>> = { percent: "%", shares: "×" };
function Footer({ form }: { form: ExpenseForm }) {
  const r = buildExpenseInput({ ...form, description: form.description || "-" });
  const left = leftover(form);
  if (!r.ok && r.code === "AMOUNT") return <p className="text-[13px] text-muted">Enter an amount to see the split.</p>;
  if (left && !left.done) return <p data-testid="split-remaining" className="text-[13px] font-semibold text-owe">{left.text}</p>;
  if (r.ok || r.code === "NO_ONE_ELSE") return <p className="flex items-center gap-1 text-[13px] font-semibold text-owed"><Check className="size-4" />All assigned</p>;
  return <p role="alert" className="text-[13px] font-semibold text-danger">{r.error}</p>;
}

export function SplitEditor({ form, members, onChange, meId }: Props) {
  const owed = new Map(previewShares(form)?.map((s) => [s.userId, s.owedMinor]) ?? []);
  const toggles = usesToggles(form.splitType);
  const showPreview = form.splitType !== "exact";
  const included = new Set(form.included);
  // Exact/percent/shares list everyone (blank or 0 leaves a person out); equal/adjustment use the toggles.
  const toggle = (id: string) =>
    onChange({ ...form, included: included.has(id) ? form.included.filter((x) => x !== id) : members.filter((m) => included.has(m.id) || m.id === id).map((m) => m.id) });
  const setValue = (id: string, v: string) => onChange({ ...form, values: { ...form.values, [id]: sanitizeAmountInput(v, form.values[id] ?? "", form.splitType === "percent" ? undefined : form.currencyCode) } }); // "3,5%" is 3.5 in any currency (hunt #23)

  return (
    <div data-testid="split-editor" className="space-y-3">
      <Segmented value={form.splitType} options={OPTIONS} onChange={(mode) => mode !== form.splitType && onChange(switchSplit(form, mode))} testIdPrefix="split-mode" className="grid w-full grid-cols-5" />
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {members.map((m) => {
          const on = toggles ? included.has(m.id) : true;
          const name = m.id === meId ? "You" : m.name;
          const preview = on && owed.has(m.id) ? formatMoney(owed.get(m.id)!, form.currencyCode) : "—";
          const who = (
            <>
              {toggles && (
                <span className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-sm border transition", on ? "border-ink bg-ink text-on-ink" : "border-border-strong bg-surface")}>
                  {on && <Check className="size-3.5" strokeWidth={3} />}
                </span>
              )}
              <Avatar user={m} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{name}</span>
                {showPreview && form.splitType !== "equal" && <span className="block text-[12px] tabular-nums text-muted sm:hidden">{preview}</span>}
              </span>
            </>
          );
          return (
            <li key={m.id} className="flex min-h-14 items-center gap-3 px-3 py-1.5">
              {toggles ? (
                <button type="button" role="checkbox" aria-checked={on} aria-label={`Include ${m.name}`} data-testid={`split-include-${m.id}`} onClick={() => toggle(m.id)}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
                  {who}
                </button>
              ) : (
                <span className="flex min-w-0 flex-1 items-center gap-3">{who}</span>
              )}
              {form.splitType !== "equal" && (on || !toggles) && (
                <span className="flex shrink-0 items-center gap-1.5">
                  <input
                    data-testid={`split-value-${m.id}`}
                    inputMode="decimal"
                    aria-label={`${m.name} ${form.splitType}`}
                    value={form.values[m.id] ?? ""}
                    placeholder="0"
                    onChange={(e) => setValue(m.id, e.target.value)}
                    className="h-10 w-20 rounded-md bg-bg-subtle px-3 text-right tabular-nums outline-none focus:bg-surface focus:ring-2 focus:ring-accent sm:w-24"
                  />
                  {SUFFIX[form.splitType] && <span className="w-4 text-[13px] text-muted">{SUFFIX[form.splitType]}</span>}
                </span>
              )}
              {showPreview && (
                <span className={cn("w-20 shrink-0 text-right text-[13px] tabular-nums text-muted", form.splitType !== "equal" && "hidden sm:block")}>{preview}</span>
              )}
            </li>
          );
        })}
      </ul>
      <Footer form={form} />
    </div>
  );
}

// Split modes with a live preview from core's computeShares. Disabling Save is the parent's job (buildExpense).
import { formatMoney } from "@repo/core";
import type { PublicUser } from "@repo/validator/responses";
import { Check } from "lucide-react";
import { buildExpense, leftToAssign, type SplitForm, type SplitMode } from "../lib/splitForm";
import { cn } from "../lib/cn";
import { Avatar } from "./Avatar";
import { Segmented } from "./ui/segmented";

type Props = { form: SplitForm; members: PublicUser[]; onChange: (f: SplitForm) => void; meId?: string };

const MODES: { value: SplitMode; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: "Exact" },
  { value: "percent", label: "Percent" },
  { value: "shares", label: "Shares" },
  { value: "adjustment", label: "Adjust" },
];
const SUFFIX: Partial<Record<SplitMode, string>> = { percent: "%", shares: "shares" };
const pct = (bp: number) => `${Math.floor(bp / 100)}.${String(bp % 100).padStart(2, "0")}%`;

function Footer({ form }: { form: SplitForm }) {
  const r = buildExpense({ ...form, description: form.description || "-" });
  const left = leftToAssign(form);
  if (!r.ok && r.code === "AMOUNT") return <p className="text-[13px] text-faint">Enter an amount to see the split.</p>;
  if (left && (left.kind === "money" ? left.left !== 0n : left.left !== 0)) {
    const over = left.kind === "money" ? left.left < 0n : left.left < 0;
    const text =
      left.kind === "money"
        ? formatMoney(left.left < 0n ? -left.left : left.left, form.currencyCode)
        : pct(Math.abs(left.left));
    return <p data-testid="split-remaining" className={cn("text-[13px] font-semibold", over ? "text-owe" : "text-muted")}>{text} {over ? "over" : "left"}</p>;
  }
  if (r.ok) return <p className="flex items-center gap-1 text-[13px] font-semibold text-owed"><Check className="size-4" />All assigned</p>;
  return <p className="text-[13px] font-semibold text-danger">{r.error}</p>;
}

export function SplitEditor({ form, members, onChange, meId }: Props) {
  const preview = buildExpense({ ...form, description: form.description || "-" });
  const owed = new Map(preview.ok ? preview.shares.map((s) => [s.userId, s.owedMinor]) : []);
  const included = new Set(form.participantIds);
  const toggle = (id: string) =>
    onChange({
      ...form,
      participantIds: included.has(id) ? form.participantIds.filter((x) => x !== id) : members.filter((m) => included.has(m.id) || m.id === id).map((m) => m.id),
    });
  const setValue = (id: string, v: string) => onChange({ ...form, values: { ...form.values, [id]: v } });

  return (
    <div data-testid="split-editor" className="space-y-3">
      <Segmented value={form.mode} options={MODES} onChange={(mode) => onChange({ ...form, mode, values: {} })} testIdPrefix="split-mode" className="flex w-full overflow-x-auto" />
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {members.map((m) => {
          const on = included.has(m.id);
          return (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={`Include ${m.name}`}
                data-testid={`split-include-${m.id}`}
                onClick={() => toggle(m.id)}
                className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-sm border transition", on ? "border-ink bg-ink text-on-ink" : "border-border-strong bg-surface")}
              >
                {on && <Check className="size-3.5" strokeWidth={3} />}
              </button>
              <Avatar user={m} size={32} />
              <span className="min-w-0 flex-1 truncate font-semibold">{m.id === meId ? "You" : m.name}</span>
              {form.mode !== "equal" && on && (
                <span className="flex items-center gap-1.5">
                  <input
                    data-testid={`split-value-${m.id}`}
                    inputMode="decimal"
                    aria-label={`${m.name} ${form.mode}`}
                    value={form.values[m.id] ?? (form.mode === "shares" ? "1" : "")}
                    placeholder="0"
                    onChange={(e) => setValue(m.id, e.target.value)}
                    className="h-9 w-24 rounded-md bg-bg-subtle px-3 text-right tabular-nums outline-none focus:bg-surface focus:ring-2 focus:ring-accent"
                  />
                  {SUFFIX[form.mode] && <span className="w-10 text-[13px] text-muted">{SUFFIX[form.mode]}</span>}
                </span>
              )}
              <span className="w-20 text-right text-[13px] tabular-nums text-muted">
                {on && owed.has(m.id) ? formatMoney(owed.get(m.id)!, form.currencyCode) : "—"}
              </span>
            </li>
          );
        })}
      </ul>
      <Footer form={form} />
    </div>
  );
}

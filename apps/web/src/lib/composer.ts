// Composer helpers on top of splitForm: payer toggling, payer-independent preview, mode switching, hints.
import type { Share } from "@repo/core";
import { buildExpense, type FormErrorCode, type SplitForm, type SplitMode } from "./splitForm";

/** Single ↔ multiple payers. Turning it on hands the whole amount to the current payer, so the form stays valid. */
export function toggleMultiPayer(form: SplitForm, memberIds: string[], meId: string): SplitForm {
  if (form.payerIds.length > 1) {
    const top = Object.entries(form.payerAmounts)
      .map(([id, v]) => [id, Number(v.trim() || 0)] as const)
      .filter(([id, v]) => form.payerIds.includes(id) && v > 0)
      .sort((a, b) => b[1] - a[1])[0];
    return { ...form, payerIds: [top ? top[0] : meId], payerAmounts: {} };
  }
  const current = form.payerIds[0] ?? meId;
  return { ...form, payerIds: memberIds, payerAmounts: form.amount.trim() ? { [current]: form.amount.trim() } : {} };
}

/** Owed shares don't depend on who paid: preview with a single payer so payer typos never blank the split. */
export function splitPreview(form: SplitForm): Share[] | null {
  const r = buildExpense({ ...form, description: form.description || "-", payerIds: [form.payerIds[0] ?? "-"], payerAmounts: {} });
  return r.ok ? r.shares : null;
}

const PAYER_CODES: FormErrorCode[] = ["NO_PAYERS", "PAYERS_SUM_MISMATCH"];
export const isPayerError = (code: FormErrorCode) => PAYER_CODES.includes(code);

/** Exact/percent/shares list every member (a 0 excludes them); equal/adjustment keep the include toggles. */
export const usesToggles = (mode: SplitMode) => mode === "equal" || mode === "adjustment";
export function setMode(form: SplitForm, mode: SplitMode, memberIds: string[]): SplitForm {
  return { ...form, mode, values: {}, participantIds: usesToggles(mode) ? form.participantIds : memberIds };
}

export { suggestCategory } from "@repo/core";

const local = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y!, m! - 1, day!);
};

/** "Today", "Yesterday", "30 Nov", or "1 Jan 2025" for another year. Dates are local YYYY-MM-DD. */
export function dateChipLabel(date: string, today: string): string {
  const d = local(date);
  const t = local(today);
  const days = Math.round((t.getTime() - d.getTime()) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  if (d.getFullYear() !== t.getFullYear()) opts.year = "numeric";
  return new Intl.DateTimeFormat("en-GB", opts).format(d);
}

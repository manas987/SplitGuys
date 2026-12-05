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

// ponytail: keyword table, not NLP; extend the list when users report misses.
const KEYWORDS: [RegExp, string][] = [
  [/\b(taxi|cab|uber|lyft|ola|rickshaw)\b/i, "taxi"],
  [/\b(flight|plane|airfare)\b/i, "plane"],
  [/\b(train|bus|metro|subway)\b/i, "bus_train"],
  [/\b(fuel|petrol|gas station|diesel)\b/i, "gas_fuel"],
  [/\b(parking)\b/i, "parking"],
  [/\b(hotel|hostel|airbnb|stay)\b/i, "hotel"],
  [/\b(dinner|lunch|breakfast|brunch|restaurant|cafe|coffee|pizza|meal)\b/i, "dining_out"],
  [/\b(groceries|grocery|supermarket)\b/i, "groceries"],
  [/\b(beer|wine|drinks|bar)\b/i, "liquor"],
  [/\b(movie|movies|cinema|film)\b/i, "movies"],
  [/\b(concert|gig|music)\b/i, "music"],
  [/\b(rent)\b/i, "rent"],
  [/\b(electricity|power bill)\b/i, "electricity"],
  [/\b(water bill)\b/i, "water"],
  [/\b(wifi|internet|phone|broadband)\b/i, "tv_phone_internet"],
  [/\b(gift|present)\b/i, "gifts"],
  [/\b(doctor|pharmacy|medicine|hospital)\b/i, "medical"],
];
export const suggestCategory = (description: string) => KEYWORDS.find(([re]) => re.test(description))?.[1] ?? null;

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

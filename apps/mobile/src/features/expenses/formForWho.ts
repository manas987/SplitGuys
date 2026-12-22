import { type ExpenseForm, type ExpenseLike, formFromExpense, newForm, todayIso } from "@repo/core";

type Who = {
  me: string; key: string; firstKey: string; groupId: string | null; people: string[];
  defaultCurrency: string; expense?: ExpenseLike;
};
export type Built = { form: ExpenseForm; builtFor: string; base?: ExpenseForm };

/**
 * The form for the picked "who". Rebuilt only when who changes (a refetch must not reset the split).
 * Editing and back on the expense's own group/people: the expense's own split again, keeping typed text.
 * `base` is set when the dirty check should compare against a new pristine form.
 */
export function formForWho(prev: Built | null, w: Who): Built {
  const f = prev?.form;
  if (prev && prev.builtFor === w.key) return prev;
  const typed = f && { description: f.description, amount: f.amount, category: f.category, details: f.details };
  if (w.expense && w.key === w.firstKey) {
    const base = formFromExpense(w.expense, w.people);
    return { form: { ...base, ...typed }, builtFor: w.key, base };
  }
  // A picked group brings its own currency (as on web); picking friends keeps what's set.
  const currencyCode = (w.groupId ? w.defaultCurrency : f?.currencyCode) ?? w.defaultCurrency;
  const fresh = newForm({ me: w.me, people: w.people, currencyCode, groupId: w.groupId, date: f?.date ?? todayIso() });
  if (!f) return { form: fresh, builtFor: w.key, base: fresh };
  return { form: { ...fresh, ...typed, baseUpdatedAt: f.baseUpdatedAt }, builtFor: w.key };
}

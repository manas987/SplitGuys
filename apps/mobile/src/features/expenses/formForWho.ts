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
  if (prev && prev.builtFor === w.key) {
    // Opened on a stale cached copy and not touched yet: the newer version replaces it, so Save doesn't 409 (hunt #19).
    const untouched = prev.base && JSON.stringify(prev.base) === JSON.stringify(prev.form);
    if (!(w.expense && w.key === w.firstKey && untouched && w.expense.updatedAt && w.expense.updatedAt !== prev.form.baseUpdatedAt)) return prev;
    const base = formFromExpense(w.expense, w.people);
    return { form: base, builtFor: w.key, base };
  }
  const typed = f && { description: f.description, amount: f.amount, category: f.category, details: f.details };
  if (w.expense && w.key === w.firstKey) {
    const base = formFromExpense(w.expense, w.people);
    return { form: { ...base, ...typed }, builtFor: w.key, base };
  }
  // A picked group brings its own currency (as on web); picking friends keeps what's set. A typed amount keeps
  // its currency: 500 INR moved to a USD group must not silently become 500 USD (hunt #9).
  const currencyCode = (f?.amount.trim() ? f.currencyCode : w.groupId ? w.defaultCurrency : f?.currencyCode) ?? w.defaultCurrency;
  const fresh = newForm({ me: w.me, people: w.people, currencyCode, groupId: w.groupId, date: f?.date ?? todayIso() });
  if (!f) return { form: fresh, builtFor: w.key, base: fresh };
  return { form: { ...fresh, ...typed, baseUpdatedAt: f.baseUpdatedAt }, builtFor: w.key };
}

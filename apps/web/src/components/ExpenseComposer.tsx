"use client";
// Add/edit expense body: composer card, amount with a currency pill, chip bar, split editor.
import { buildExpenseInput, CATEGORIES, CURRENCIES, type ExpenseForm, isDirty, sanitizeAmountInput, switchSplit, todayIso, withPeople } from "@repo/core";
import type { ExpenseInputBody } from "@repo/api-client";
import type { Friend, Group, PublicUser, User } from "@repo/validator/responses";
import { Calendar, ChevronDown, StickyNote } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { dateChipLabel, suggestCategory } from "../lib/composer";
import { CategoryTile } from "./CategoryTile";
import { ComposerContext } from "./ComposerContext";
import { PayerPicker } from "./PayerPicker";
import { ReceiptUploader } from "./ReceiptUploader";
import { SplitEditor } from "./SplitEditor";
import { Button } from "./ui/button";
import { DatePicker } from "./ui/date-picker";
import { FormError, Select, pillStyles } from "./ui/field";
import { Chip } from "./ui/segmented";

type Props = {
  me: User;
  groups: Group[];
  friends: Friend[];
  initial: ExpenseForm;
  initialFriendIds: string[];
  /** Editing an expense that has a receipt: a picked file replaces it, so say so. */
  hasReceipt?: boolean;
  /** Fallback members (e.g. users on an expense being edited). */
  extraUsers?: PublicUser[];
  lockContext?: boolean;
  saving: boolean;
  serverError: string | null;
  submitLabel: string;
  onSave: (input: ExpenseInputBody, receipt: File | null) => void;
  onCancel: () => void;
  /** Told whenever the form gains or loses unsaved changes (the modal asks before discarding them). */
  onDirty?: (dirty: boolean) => void;
};

const CATEGORY_GROUPS = [...new Set(CATEGORIES.map((c) => c.group))];

export function ExpenseComposer(p: Props) {
  const { me } = p;
  const [form, setForm] = useState(p.initial);
  const [friendIds, setFriendIds] = useState(p.initialFriendIds);
  const [notesOpen, setNotesOpen] = useState(Boolean(p.initial.details));
  const [receipt, setReceipt] = useState<File | null>(null);
  const [categoryPicked, setCategoryPicked] = useState(p.initial.category !== "general");
  const meUser: PublicUser = { id: me.id, name: me.name, status: me.status };

  const members = useMemo(() => {
    const group = form.groupId ? p.groups.find((g) => g.id === form.groupId) : undefined;
    if (group) {
      const ids = new Set(group.members.map((m) => m.id));
      const left = (p.extraUsers ?? []).filter((u) => !ids.has(u.id)).map((u) => ({ ...u, name: `${u.name} (left)` }));
      return [...group.members, ...left]; // shown, so nobody is charged out of sight (hunt #16)
    }
    if (form.groupId) return p.extraUsers ?? [meUser];
    const known = new Map([...p.friends.map((f) => [f.user.id, f.user] as const), ...(p.extraUsers ?? []).map((u) => [u.id, u] as const)]);
    return [meUser, ...friendIds.flatMap((id) => (id !== me.id && known.get(id) ? [known.get(id)!] : []))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.groupId, friendIds, p.groups, p.friends, p.extraUsers]);

  // Someone joined the group while the form was open: their row shows, so its values must count (hunt #15).
  // eslint-disable-next-line react/set-state-in-effect -- syncs the form with refetched server data
  useEffect(() => { if (form.groupId) setForm((f) => withPeople(f, members.map((m) => m.id))); }, [members]); // eslint-disable-line react-hooks/exhaustive-deps

  const switchGroup = (groupId: string | null) => {
    const g = p.groups.find((x) => x.id === groupId);
    const ids = g ? g.members.map((m) => m.id) : [me.id, ...friendIds];
    // Through switchSplit, so Shares mode gets its default 1 each instead of blank rows.
    setForm(switchSplit({ ...form, groupId, people: ids, included: ids, payer: me.id,
      // A typed amount keeps its currency: 500 INR moved to a USD group must not become 500 USD (hunt #9).
      currencyCode: form.amount.trim() ? form.currencyCode : g?.defaultCurrency ?? form.currencyCode }, form.splitType));
  };
  // Functional updates, deciding on/off from the current state: an "Add person" that lands later calls this from
  // an older render, and must not undo a chip tapped meanwhile (hunt #14: hidden but still charged).
  const toggleFriend = (id: string) => {
    setFriendIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setForm((f) => {
      const on = f.people.includes(id);
      const drop = (xs: string[]) => (on ? xs.filter((x) => x !== id) : [...xs, id]);
      return {
        ...f, people: drop(f.people), included: drop(f.included), payer: on && f.payer === id ? me.id : f.payer,
        values: f.splitType === "shares" && !on ? { ...f.values, [id]: "1" } : f.values, // a new person gets 1 share
      };
    });
  };

  const result = buildExpenseInput(form, me.id);
  const dirty = isDirty(withPeople(p.initial, form.people), form) || !!receipt; // a joined member isn't an edit
  // Braces: a value returned here would become the effect cleanup (and crash when React calls it).
  useEffect(() => { p.onDirty?.(dirty); }, [dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof ExpenseForm>(k: K, v: ExpenseForm[K]) => setForm({ ...form, [k]: v });
  const describe = (description: string) => {
    const guess = categoryPicked ? null : suggestCategory(description);
    setForm({ ...form, description, ...(categoryPicked ? {} : { category: guess ?? "general" }) });
  };
  const lockedLabel = form.groupId ? (p.groups.find((g) => g.id === form.groupId)?.name ?? "Group") : members.filter((m) => m.id !== me.id).map((m) => m.name).join(", ") || "friends";

  return (
    <form
      className="flex min-h-full flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (result.ok) p.onSave(result.body, receipt);
      }}
    >
      <div className="space-y-5 px-6 pb-6 pt-2">
        <ComposerContext groups={p.groups} friends={p.friends} groupId={form.groupId} friendIds={friendIds} locked={Boolean(p.lockContext)} lockedLabel={lockedLabel} onGroup={switchGroup} onToggleFriend={toggleFriend} />

        <div className="rounded-xl border border-border bg-surface p-5 shadow-2">
          <div className="flex items-center gap-3">
            <Select aria-label="Category" data-testid="expense-category" value={form.category} onChange={(e) => (setCategoryPicked(true), set("category", e.target.value))}
              className="group relative cursor-pointer rounded-md outline-none transition hover:ring-2 hover:ring-border-strong focus-visible:ring-2 focus-visible:ring-accent"
              trigger={<>
                <CategoryTile category={form.category} size={56} />
                <span aria-hidden className="absolute -bottom-1 -right-1 inline-flex size-5 items-center justify-center rounded-full border-2 border-surface bg-ink text-on-ink"><ChevronDown className="size-3" /></span>
              </>}>
              {CATEGORY_GROUPS.map((g) => (
                <optgroup key={g} label={g}>
                  {CATEGORIES.filter((c) => c.group === g).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </optgroup>
              ))}
            </Select>
            <input
              data-testid="expense-description"
              autoFocus
              data-autofocus
              value={form.description}
              maxLength={140}
              onChange={(e) => describe(e.target.value)}
              placeholder="What was it for?"
              aria-label="Description"
              className="min-w-0 flex-1 bg-transparent text-[20px] font-semibold tracking-[-0.01em] outline-none placeholder:font-normal placeholder:text-muted"
            />
          </div>
          <div className="mt-4 flex items-center gap-3 border-t border-border pt-4">
            <Select pill data-testid="expense-currency" aria-label="Currency" value={form.currencyCode} onChange={(e) => set("currencyCode", e.target.value)}>
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </Select>
            <input
              data-testid="expense-amount"
              inputMode="decimal"
              value={form.amount}
              onChange={(e) => set("amount", sanitizeAmountInput(e.target.value, form.amount, form.currencyCode))}
              placeholder="0.00"
              spellCheck={false}
              autoComplete="off"
              aria-label="Amount"
              className="min-w-0 flex-1 bg-transparent font-display text-[40px] leading-[44px] tracking-[-0.01em] tabular-nums outline-none placeholder:text-muted focus:placeholder:text-transparent"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DatePicker data-testid="expense-date" aria-label="Date" value={form.date} onChange={(d) => set("date", d)} className={`${pillStyles} hit relative inline-flex cursor-pointer items-center gap-1.5 hover:border-border-strong`}>
            <Calendar className="size-4 text-muted" />
            {dateChipLabel(form.date, todayIso())}
          </DatePicker>
          <Chip active={notesOpen} onClick={() => setNotesOpen(!notesOpen)} data-testid="expense-notes-toggle">
            <StickyNote className="size-4" /> Notes
          </Chip>
        </div>
        {notesOpen && (
          <textarea
            data-testid="expense-notes"
            value={form.details}
            maxLength={2000}
            onChange={(e) => set("details", e.target.value)}
            placeholder="Add notes"
            className="min-h-20 w-full rounded-md bg-bg-subtle px-4 py-3 outline-none focus:bg-surface focus:ring-2 focus:ring-accent"
          />
        )}

        <PayerPicker form={form} members={members} meId={me.id} onChange={setForm} />
        <SplitEditor form={form} members={members} meId={me.id} onChange={setForm} />
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <ReceiptUploader compact onFile={setReceipt} fileName={receipt?.name}
              label={p.hasReceipt ? "Replace the receipt (optional)" : "Attach a receipt (optional)"} />
          </div>
          {/* Picked the wrong photo: take it off again (hunt #20). */}
          {receipt && <Button type="button" size="sm" variant="ghost" data-testid="receipt-clear" onClick={() => setReceipt(null)}>Remove</Button>}
        </div>
      </div>

      <div className="sticky bottom-0 mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-border bg-surface px-6 py-4">
        <div className="mr-auto min-w-0">
          {p.serverError ? <FormError>{p.serverError}</FormError> : !result.ok && <p data-testid="expense-save-hint" className="text-[13px] text-muted">{result.error}</p>}
        </div>
        <Button variant="ghost" onClick={p.onCancel}>Cancel</Button>
        <Button type="submit" data-testid="expense-save" disabled={!result.ok} loading={p.saving} arrow>
          {p.submitLabel}
        </Button>
      </div>
    </form>
  );
}

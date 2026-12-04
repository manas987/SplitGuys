"use client";
// Add/edit expense body: Kora-style composer card, Grain-style amount + currency pill, chip bar, split editor.
import { CATEGORIES, CURRENCIES } from "@repo/core";
import type { ExpenseInputBody } from "@repo/api-client";
import type { Friend, Group, PublicUser, User } from "@repo/validator/responses";
import { Calendar, ChevronDown, StickyNote } from "lucide-react";
import { useMemo, useState } from "react";
import { buildExpense, type SplitForm } from "../lib/splitForm";
import { cn } from "../lib/cn";
import { CategoryTile } from "./CategoryTile";
import { PayerPicker } from "./PayerPicker";
import { ReceiptUploader } from "./ReceiptUploader";
import { SplitEditor } from "./SplitEditor";
import { Button } from "./ui/button";
import { FormError } from "./ui/field";
import { Chip } from "./ui/segmented";

type Props = {
  me: User;
  groups: Group[];
  friends: Friend[];
  initial: SplitForm;
  initialFriendIds: string[];
  /** Fallback members (e.g. users on an expense being edited). */
  extraUsers?: PublicUser[];
  lockContext?: boolean;
  saving: boolean;
  serverError: string | null;
  submitLabel: string;
  onSave: (input: ExpenseInputBody, receipt: File | null) => void;
  onCancel: () => void;
};

const CATEGORY_GROUPS = [...new Set(CATEGORIES.map((c) => c.group))];
const pill = "h-9 rounded-full border border-border bg-surface px-3.5 text-[13px] font-semibold outline-none focus:ring-2 focus:ring-accent";

export function ExpenseComposer(p: Props) {
  const { me } = p;
  const [form, setForm] = useState(p.initial);
  const [friendIds, setFriendIds] = useState(p.initialFriendIds);
  const [notesOpen, setNotesOpen] = useState(Boolean(p.initial.details));
  const [receipt, setReceipt] = useState<File | null>(null);
  const meUser: PublicUser = { id: me.id, name: me.name, email: me.email, status: me.status };

  const members = useMemo(() => {
    const group = form.groupId ? p.groups.find((g) => g.id === form.groupId) : undefined;
    if (group) return group.members;
    if (form.groupId) return p.extraUsers ?? [meUser];
    const known = new Map([...p.friends.map((f) => [f.user.id, f.user] as const), ...(p.extraUsers ?? []).map((u) => [u.id, u] as const)]);
    return [meUser, ...friendIds.flatMap((id) => (id !== me.id && known.get(id) ? [known.get(id)!] : []))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.groupId, friendIds, p.groups, p.friends, p.extraUsers]);

  const switchGroup = (groupId: string | null) => {
    const g = p.groups.find((x) => x.id === groupId);
    const ids = g ? g.members.map((m) => m.id) : [me.id, ...friendIds];
    setForm({ ...form, groupId, participantIds: ids, payerIds: [me.id], payerAmounts: {}, values: {}, currencyCode: g?.defaultCurrency ?? form.currencyCode });
  };
  const toggleFriend = (id: string) => {
    const on = friendIds.includes(id);
    setFriendIds(on ? friendIds.filter((x) => x !== id) : [...friendIds, id]);
    setForm({
      ...form,
      participantIds: on ? form.participantIds.filter((x) => x !== id) : [...form.participantIds, id],
      payerIds: form.payerIds.length > 1 ? form.payerIds.filter((x) => x !== id).concat(on ? [] : [id]) : form.payerIds[0] === id ? [me.id] : form.payerIds,
    });
  };

  const result = buildExpense(form);
  const set = <K extends keyof SplitForm>(k: K, v: SplitForm[K]) => setForm({ ...form, [k]: v });

  return (
    <form
      className="flex min-h-full flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (result.ok) p.onSave(result.input, receipt);
      }}
    >
      <div className="space-y-5 px-6 pb-6 pt-2">
        <div className="flex flex-wrap items-center gap-2 text-[14px]">
          <span className="text-muted">With you and</span>
          {!p.lockContext ? (
            <select data-testid="expense-group" aria-label="Group" value={form.groupId ?? ""} onChange={(e) => switchGroup(e.target.value || null)} className={pill}>
              <option value="">No group</option>
              {p.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          ) : (
            <span className="rounded-full bg-bg-subtle px-3 py-1.5 text-[13px] font-semibold">
              {form.groupId ? (p.groups.find((g) => g.id === form.groupId)?.name ?? "Group") : members.filter((m) => m.id !== me.id).map((m) => m.name).join(", ") || "friends"}
            </span>
          )}
          {!form.groupId && !p.lockContext &&
            p.friends.map((f) => (
              <Chip key={f.user.id} active={friendIds.includes(f.user.id)} onClick={() => toggleFriend(f.user.id)} data-testid={`expense-friend-${f.user.id}`}>
                {f.user.name}
              </Chip>
            ))}
        </div>

        <div className="rounded-xl border border-border bg-surface p-5 shadow-2">
          <div className="flex items-center gap-3">
            <label className="relative cursor-pointer" title="Category">
              <CategoryTile category={form.category} size={56} />
              <select aria-label="Category" data-testid="expense-category" value={form.category} onChange={(e) => set("category", e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
                {CATEGORY_GROUPS.map((g) => (
                  <optgroup key={g} label={g}>
                    {CATEGORIES.filter((c) => c.group === g).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <input
              data-testid="expense-description"
              autoFocus
              data-autofocus
              value={form.description}
              maxLength={140}
              onChange={(e) => set("description", e.target.value)}
              placeholder="What was it for?"
              aria-label="Description"
              className="min-w-0 flex-1 bg-transparent text-[20px] font-semibold tracking-[-0.01em] outline-none placeholder:font-normal placeholder:text-faint"
            />
          </div>
          <div className="mt-4 flex items-center gap-3 border-t border-border pt-4">
            <span className="relative">
              <select data-testid="expense-currency" aria-label="Currency" value={form.currencyCode} onChange={(e) => set("currencyCode", e.target.value)} className={cn(pill, "appearance-none pr-8")}>
                {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 size-4 text-muted" />
            </span>
            <input
              data-testid="expense-amount"
              inputMode="decimal"
              value={form.amount}
              onChange={(e) => set("amount", e.target.value.replace(/,/g, ""))}
              placeholder="0.00"
              aria-label="Amount"
              className="min-w-0 flex-1 bg-transparent font-serif text-[40px] leading-[44px] tracking-[-0.01em] tabular-nums outline-none placeholder:text-faint"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className={cn(pill, "inline-flex items-center gap-1.5")}>
            <Calendar className="size-4 text-muted" />
            <input type="date" data-testid="expense-date" aria-label="Date" value={form.date} onChange={(e) => e.target.value && set("date", e.target.value)} className="bg-transparent outline-none" />
          </label>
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
        <ReceiptUploader compact onFile={setReceipt} fileName={receipt?.name} label="Attach a receipt (optional)" />
      </div>

      <div className="glass sticky bottom-0 mt-auto flex items-center justify-end gap-2 border-t border-border px-6 py-4">
        <div className="mr-auto min-w-0">
          <FormError>{p.serverError}</FormError>
        </div>
        <Button variant="ghost" onClick={p.onCancel}>Cancel</Button>
        <Button type="submit" data-testid="expense-save" disabled={!result.ok} loading={p.saving} arrow>
          {p.submitLabel}
        </Button>
      </div>
    </form>
  );
}

"use client";
// ?expense=<id> → right drawer: header, meta chips, paid/owed, receipt, comments, edit/delete/restore.
import { categoryLabel, longDate } from "@repo/core";
import { useDeleteExpense, useGroups, useMe, useRestoreExpense } from "@repo/api-client/react";
import type { Expense } from "@repo/validator/responses";
import Link from "next/link";
import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import { toast, toastUndo } from "../lib/toast";
import { useExpenseMaybe } from "../lib/queries";
import { Avatar } from "./Avatar";
import { CategoryTile } from "./CategoryTile";
import { Comments } from "./Comments";
import { MoneyText } from "./MoneyText";
import { ReceiptPanel } from "./ReceiptPanel";
import { ErrorState, Skeleton } from "./States";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

type Props = { expenseId: string; onClose: () => void; onEdit: (id: string) => void };

function People({ title, e, field, meId }: { title: string; e: Expense; field: "paidMinor" | "owedMinor"; meId: string }) {
  // Payer first, then you, then alphabetical.
  const nameOf = (id: string) => e.users.find((u) => u.id === id)?.name ?? "";
  const paid = (id: string) => BigInt(e.shares.find((s) => s.userId === id)?.paidMinor ?? "0") > 0n;
  const rank = (id: string) => (paid(id) ? 0 : id === meId ? 1 : 2);
  const rows = e.shares
    .filter((s) => BigInt(s[field]) > 0n)
    .sort((a, b) => rank(a.userId) - rank(b.userId) || nameOf(a.userId).localeCompare(nameOf(b.userId)));
  return (
    <section>
      <h3 className="micro mb-2 text-muted">{title}</h3>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {rows.map((s) => {
          const u = e.users.find((x) => x.id === s.userId) ?? { id: s.userId, name: "Someone" };
          return (
            <li key={s.userId} className="flex items-center gap-3 px-3 py-2.5">
              <Avatar user={u} size={32} />
              <span className="flex-1 truncate font-semibold">{u.id === meId ? "You" : u.name}</span>
              <MoneyText minor={s[field]} currency={e.currencyCode} className="font-semibold" />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function ExpenseDrawer({ expenseId, onClose, onEdit }: Props) {
  const q = useExpenseMaybe(expenseId);
  const me = useMe().data;
  const groups = useGroups().data;
  const del = useDeleteExpense();
  const restore = useRestoreExpense();
  const e = q.data;

  let body = (
    <div className="space-y-4 p-6">
      <Skeleton className="size-14 rounded-md" />
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-10 w-1/3" />
    </div>
  );
  if (q.error) body = <div className="p-6"><ErrorState error={q.error} /></div>;
  if (e && me) {
    const author = e.author ?? e.users.find((u) => u.id === e.createdBy);
    const group = groups?.find((g) => g.id === e.groupId);
    const deleted = e.deletedAt !== null;
    // My groups list holds live groups I'm in: not there = deleted or I left, and the server refuses every write.
    const groupGone = !!e.groupId && !!groups && !group;
    const fail = (what: string) => (err: Error) => toast(`Couldn't ${what}: ${err.message}`);
    body = (
      <div className="space-y-7 px-6 pt-2">
        <header>
          <CategoryTile category={e.category} payment={e.isPayment} size={56} />
          <h2 aria-hidden className="mt-4 font-display text-[28px] leading-[34px] tracking-[-0.01em]">{e.description}</h2>
          <MoneyText minor={e.amountMinor} currency={e.currencyCode} className="mt-1 block font-display text-[40px] leading-[44px] tracking-[-0.01em]" />
          <p className="mt-2 text-[13px] text-muted">
            Added by {author?.id === me.id ? "you" : (author?.name ?? "someone")} on {longDate(e.createdAt || e.date)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-[13px]">
            {e.groupId && (
              <Link href={`/groups/${e.groupId}`} className="rounded-full bg-bg-subtle px-3 py-1 font-semibold text-text underline-offset-2 hover:underline">{group?.name ?? "Group"}</Link>
            )}
            {[longDate(e.date), e.currencyCode, e.isPayment ? "Payment" : categoryLabel(e.category)].map((t) => (
              <span key={t} className="rounded-full bg-bg-subtle px-3 py-1 text-muted">{t}</span>
            ))}
          </div>
        </header>

        {groupGone ? (
          <p className="rounded-lg bg-bg-subtle px-4 py-3 text-[14px] text-muted">This group was deleted or you left it, so this expense is read-only.</p>
        ) : deleted ? (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-warning-bg px-4 py-3">
            <span className="text-[14px]">This expense was deleted.</span>
            <Button size="sm" variant="secondary" data-testid="expense-restore" loading={restore.isPending} onClick={() => restore.mutate(e.id, { onError: fail("restore it") })}>
              <RotateCcw className="size-3.5" /> Restore
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            {!e.isPayment && (
              <Button variant="secondary" size="sm" data-testid="expense-edit" onClick={() => onEdit(e.id)}>
                <Pencil className="size-3.5" /> Edit
              </Button>
            )}
            <Button variant="danger" size="sm" data-testid="expense-delete" loading={del.isPending} onClick={() => del.mutate(e.id, { onError: fail("delete it"), onSuccess: (r) => (r === null ? toast("Delete saved offline") : toastUndo("Expense deleted", () => restore.mutate(e.id, { onError: fail("undo") }))) })}>
              <Trash2 className="size-3.5" /> Delete
            </Button>
          </div>
        )}

        {e.details && <p className="whitespace-pre-wrap rounded-lg bg-bg-subtle px-4 py-3 text-[14px]">{e.details}</p>}
        <People title="Paid by" e={e} field="paidMinor" meId={me.id} />
        <People title={e.isPayment ? "Paid to" : "Owed by"} e={e} field="owedMinor" meId={me.id} />

        <ReceiptPanel expenseId={e.id} description={e.description} receipt={e.receipt} readOnly={deleted || groupGone} />

        <Comments expenseId={e.id} meId={me.id} readOnly={deleted || groupGone} />
      </div>
    );
  }

  return (
    <Dialog open onClose={onClose} kind="drawer" title={e?.description ?? "Expense"} testId="expense-drawer" hideTitle>
      {body}
    </Dialog>
  );
}

"use client";
// ?expense=<id> → right drawer: header, meta chips, paid/owed, receipt, comments, edit/delete/restore.
import { useDeleteExpense, useDeleteReceipt, useGroups, useMe, useRestoreExpense, useUploadReceipt } from "@repo/api-client/react";
import type { Expense } from "@repo/validator/responses";
import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import { longDate } from "../lib/format";
import { useExpenseMaybe } from "../lib/queries";
import { Avatar } from "./Avatar";
import { CategoryTile, categoryLabel } from "./CategoryTile";
import { Comments } from "./Comments";
import { MoneyText } from "./MoneyText";
import { ReceiptUploader } from "./ReceiptUploader";
import { ErrorState, Skeleton } from "./States";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

type Props = { expenseId: string; onClose: () => void; onEdit: (id: string) => void };

function People({ title, e, field, meId }: { title: string; e: Expense; field: "paidMinor" | "owedMinor"; meId: string }) {
  const rows = e.shares.filter((s) => BigInt(s[field]) > 0n);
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
  const upload = useUploadReceipt();
  const removeReceipt = useDeleteReceipt();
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
    const author = e.users.find((u) => u.id === e.createdBy);
    const group = groups?.find((g) => g.id === e.groupId);
    const deleted = e.deletedAt !== null;
    body = (
      <div className="space-y-7 px-6 pb-8 pt-2">
        <header>
          <CategoryTile category={e.category} payment={e.isPayment} size={56} />
          <h2 className="mt-4 font-serif text-[28px] leading-[34px] tracking-[-0.01em]">{e.description}</h2>
          <MoneyText minor={e.amountMinor} currency={e.currencyCode} className="mt-1 block font-serif text-[40px] leading-[44px] tracking-[-0.01em]" />
          <p className="mt-2 text-[13px] text-muted">
            Added by {author?.id === me.id ? "you" : (author?.name ?? "someone")} on {longDate(e.createdAt || e.date)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-[13px]">
            {[longDate(e.date), group?.name ?? (e.groupId ? "Group" : "No group"), e.currencyCode, e.isPayment ? "Payment" : categoryLabel(e.category)].map((t) => (
              <span key={t} className="rounded-full border border-border px-3 py-1 font-semibold text-muted">{t}</span>
            ))}
          </div>
        </header>

        {deleted ? (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-warning-bg px-4 py-3">
            <span className="text-[14px]">This expense was deleted.</span>
            <Button size="sm" variant="secondary" data-testid="expense-restore" loading={restore.isPending} onClick={() => restore.mutate(e.id)}>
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
            <Button variant="danger" size="sm" data-testid="expense-delete" loading={del.isPending} onClick={() => del.mutate(e.id)}>
              <Trash2 className="size-3.5" /> Delete
            </Button>
          </div>
        )}

        {e.details && <p className="whitespace-pre-wrap rounded-lg bg-bg-subtle px-4 py-3 text-[14px]">{e.details}</p>}
        <People title="Paid by" e={e} field="paidMinor" meId={me.id} />
        <People title={e.isPayment ? "Paid to" : "Owed by"} e={e} field="owedMinor" meId={me.id} />

        <section>
          <h3 className="micro mb-2 text-muted">Receipt</h3>
          {e.receipt && (
            <div className="mb-3">
              <a href={e.receipt.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-border bg-bg-subtle">
                {/* eslint-disable-next-line @next/next/no-img-element -- auth-checked API image, not optimisable */}
                <img data-testid="receipt-image" src={e.receipt.url} alt={`Receipt for ${e.description}`} className="max-h-72 w-full object-contain" />
              </a>
              <button onClick={() => removeReceipt.mutate(e.id)} className="mt-1 text-[13px] text-danger hover:underline">Remove receipt</button>
            </div>
          )}
          <ReceiptUploader busy={upload.isPending} label={e.receipt ? "Replace receipt" : "Add a receipt"} onFile={(file) => upload.mutate({ expenseId: e.id, file })} />
          {upload.error && <p className="mt-1 text-[13px] text-danger">{upload.error.message}</p>}
        </section>

        <Comments expenseId={e.id} meId={me.id} />
      </div>
    );
  }

  return (
    <Dialog open onClose={onClose} kind="drawer" title="Expense" testId="expense-drawer" hideTitle={false}>
      {body}
    </Dialog>
  );
}

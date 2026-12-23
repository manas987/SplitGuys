"use client";
// ?add=1[&groupId|&friendId] → new expense; ?edit=<id> → edit. Loads context, then mounts the composer.
import { onlineManager } from "@tanstack/react-query";
import { isApiError } from "@repo/api-client";
import {
  useCreateExpense, useFriends, useGroups, useMe, useUpdateExpense, useUploadReceipt, useWithQueuedEdit,
} from "@repo/api-client/react";
import type { ExpenseInputBody } from "@repo/api-client";
import { formErrorMessage, formFromExpense, freshIdOnChange, newForm, todayIso } from "@repo/core";
import { useRef, useState } from "react";
import { toast } from "../lib/toast";
import { useExpenseMaybe } from "../lib/queries";
import { ExpenseComposer } from "./ExpenseComposer";
import { ErrorState, Skeleton } from "./States";
import { Dialog } from "./ui/dialog";

type Props = { onClose: () => void; groupId?: string | null; friendId?: string | null; editId?: string | null };

function apiMessage(e: unknown): string {
  if (isApiError(e, "SPLIT_INVALID")) return formErrorMessage(String((e.details as { reason?: string })?.reason));
  if (isApiError(e)) return e.message;
  return "Couldn't reach the server. Try again.";
}

export function AddExpenseModal({ onClose, groupId, friendId, editId }: Props) {
  const me = useMe();
  const groups = useGroups();
  const friends = useFriends();
  const existing = useWithQueuedEdit(useExpenseMaybe(editId), editId); // builds on my queued edit (hunt #27)
  const create = useCreateExpense();
  const update = useUpdateExpense();
  const upload = useUploadReceipt();
  const [error, setError] = useState<string | null>(null);
  // One id per form: a double click re-sends the same create (the server answers once); once it's
  // saved, a retry after a failed receipt upload edits it instead of adding a second expense.
  // A re-send with changed fields gets a new id: the server refuses to reuse one for different content.
  const [draftId] = useState(() => freshIdOnChange(() => crypto.randomUUID()));
  const [mine, setMine] = useState<{ id: string; updatedAt: string } | null>(null); // what this form last saved
  const editing = Boolean(editId);
  // Esc, overlay click, swipe down, ✕ and Cancel all land here; Save closes through onClose directly.
  const dirty = useRef(false);
  const requestClose = () => {
    // Already saved (only the receipt failed) or still saving: nothing typed is lost, so don't say it is (hunt #21).
    const ask = mine ? "The expense is saved, but the receipt isn't attached. Close anyway?"
      : create.isPending || update.isPending ? "It's still saving and will finish in the background. Close?"
      : dirty.current ? (editing ? "Discard your changes?" : "Discard this expense? What you typed will be lost.") : null;
    if (ask && !window.confirm(ask)) return;
    onClose();
  };
  const ready = me.data && groups.data && friends.data && (!editing || existing.data);

  async function save(input: ExpenseInputBody, receipt: File | null) {
    setError(null);
    const target = editId ?? mine?.id;
    const edit = { ...input, ...(mine ? { baseUpdatedAt: mine.updatedAt } : {}) };
    if (!receipt) { // instant: closes now; the row shows "Saving" until the server confirms
      if (target) update.fire({ expenseId: target, input: edit });
      else create.fire({ ...input, id: draftId(input) });
      toast(!onlineManager.isOnline() ? "Saved offline. It syncs when you're back online." : editing ? "Changes saved" : `Added “${input.description}”`);
      return onClose();
    }
    try {
      const saved = target ? await update.mutateAsync({ expenseId: target, input: edit }) : await create.mutateAsync({ ...input, id: draftId(input) });
      if (!saved) { // offline: queued on this device
        toast(receipt ? "Saved offline. Attach the receipt once you're back online." : "Saved offline. It syncs when you're back online.");
        return onClose();
      }
      setMine(saved);
      await upload.mutateAsync({ expenseId: saved.id, file: receipt });
      toast(editing ? "Changes saved" : `Added “${saved.description}”`);
      onClose();
    } catch (e) {
      setError(apiMessage(e));
    }
  }

  let body = (
    <div className="space-y-4 p-6">
      <Skeleton className="h-6 w-1/2" />
      <Skeleton className="h-40 w-full rounded-xl" />
      <Skeleton className="h-10 w-2/3" />
    </div>
  );
  // A missing/forbidden expense, or a payment (they can't be edited), must not spin forever or open the composer.
  if (editing && (existing.error || existing.data?.isPayment))
    body = <div className="p-6"><ErrorState error={existing.error ?? new Error("Payments can't be edited")} onRetry={existing.error ? () => void existing.refetch() : undefined} /></div>;
  else if (!ready && (!groups.data && groups.error || !friends.data && friends.error)) { // nothing cached and it failed (hunt #24)
    const q = !groups.data && groups.error ? groups : friends;
    body = <div className="p-6"><ErrorState error={q.error} onRetry={() => void q.refetch()} /></div>;
  } else if (ready) {
    const user = me.data!;
    const editGroupId = editing ? existing.data!.groupId : groupId;
    const group = editGroupId ? groups.data!.find((g) => g.id === editGroupId) : undefined;
    const friendIds = editing
      ? existing.data!.users.map((u) => u.id).filter((id) => id !== user.id)
      : friendId ? [friendId] : [];
    // Editing: keep the expense's own people too. Someone who left would otherwise drop out of the split, so even a
    // description-only edit changed their balance and was refused (hunt #16).
    const people = group ? [...new Set([...group.members.map((m) => m.id), ...(editing ? existing.data!.users.map((u) => u.id) : [])])] : editing && editGroupId ? existing.data!.users.map((u) => u.id) : [user.id, ...friendIds];
    const initial = editing
      ? formFromExpense(existing.data!, people)
      : newForm({ me: user.id, people, currencyCode: group?.defaultCurrency ?? user.defaultCurrency, groupId: group?.id ?? null, date: todayIso() });
    body = (
      <ExpenseComposer
        me={user}
        groups={groups.data!}
        friends={friends.data!}
        initial={initial}
        initialFriendIds={friendIds}
        extraUsers={existing.data?.users}
        hasReceipt={!!existing.data?.receipt}
        lockContext={editing ? false : Boolean(group || friendId)}
        saving={create.isPending || update.isPending || upload.isPending}
        serverError={error}
        submitLabel={editing ? "Save changes" : "Save"}
        onSave={save}
        onCancel={requestClose}
        onDirty={(d) => (dirty.current = d)}
      />
    );
  }

  return (
    <Dialog open onClose={requestClose} title={editing ? "Edit expense" : "Add an expense"} width={640} testId="add-expense-modal">
      {body}
    </Dialog>
  );
}

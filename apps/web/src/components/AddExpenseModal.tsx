"use client";
// ?add=1[&groupId|&friendId] → new expense; ?edit=<id> → edit. Loads context, then mounts the composer.
import { onlineManager } from "@tanstack/react-query";
import { isApiError } from "@repo/api-client";
import {
  useCreateExpense, useFriends, useGroups, useMe, useUpdateExpense, useUploadReceipt,
} from "@repo/api-client/react";
import type { ExpenseInputBody } from "@repo/api-client";
import { useState } from "react";
import { todayIso } from "../lib/format";
import { toast } from "../lib/toast";
import { useExpenseMaybe } from "../lib/queries";
import { errorMessage, fromExpense, initialForm } from "../lib/splitForm";
import { ExpenseComposer } from "./ExpenseComposer";
import { Skeleton } from "./States";
import { Dialog } from "./ui/dialog";

type Props = { onClose: () => void; groupId?: string | null; friendId?: string | null; editId?: string | null };

function apiMessage(e: unknown): string {
  if (isApiError(e, "SPLIT_INVALID")) return errorMessage(String((e.details as { reason?: string })?.reason));
  if (isApiError(e)) return e.message;
  return "Couldn't reach the server. Try again.";
}

export function AddExpenseModal({ onClose, groupId, friendId, editId }: Props) {
  const me = useMe();
  const groups = useGroups();
  const friends = useFriends();
  const existing = useExpenseMaybe(editId);
  const create = useCreateExpense();
  const update = useUpdateExpense();
  const upload = useUploadReceipt();
  const [error, setError] = useState<string | null>(null);
  const editing = Boolean(editId);
  const ready = me.data && groups.data && friends.data && (!editing || existing.data);

  async function save(input: ExpenseInputBody, receipt: File | null) {
    setError(null);
    if (!receipt) { // instant: closes now; the row shows "Saving" until the server confirms
      if (editing) update.fire({ expenseId: editId!, input });
      else create.fire(input);
      toast(!onlineManager.isOnline() ? "Saved offline. It syncs when you're back online." : editing ? "Changes saved" : `Added “${input.description}”`);
      return onClose();
    }
    try {
      const saved = editing ? await update.mutateAsync({ expenseId: editId!, input }) : await create.mutateAsync(input);
      if (!saved) { // offline: queued on this device
        toast(receipt ? "Saved offline. Attach the receipt once you're back online." : "Saved offline. It syncs when you're back online.");
        return onClose();
      }
      if (receipt) await upload.mutateAsync({ expenseId: saved.id, file: receipt });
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
  if (ready) {
    const user = me.data!;
    const group = groupId ? groups.data!.find((g) => g.id === groupId) : undefined;
    const friendIds = editing
      ? existing.data!.users.map((u) => u.id).filter((id) => id !== user.id)
      : friendId ? [friendId] : [];
    const initial = editing
      ? fromExpense(existing.data!)
      : initialForm({
          meId: user.id,
          participantIds: group ? group.members.map((m) => m.id) : [user.id, ...friendIds],
          currencyCode: group?.defaultCurrency ?? user.defaultCurrency,
          groupId: group?.id ?? null,
          today: todayIso(),
        });
    body = (
      <ExpenseComposer
        me={user}
        groups={groups.data!}
        friends={friends.data!}
        initial={initial}
        initialFriendIds={friendIds}
        extraUsers={existing.data?.users}
        lockContext={editing ? false : Boolean(group || friendId)}
        saving={create.isPending || update.isPending || upload.isPending}
        serverError={error}
        submitLabel={editing ? "Save changes" : "Save"}
        onSave={save}
        onCancel={onClose}
      />
    );
  }

  return (
    <Dialog open onClose={onClose} title={editing ? "Edit expense" : "Add an expense"} width={640} testId="add-expense-modal">
      {body}
    </Dialog>
  );
}

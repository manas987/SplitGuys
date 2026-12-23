import { shortDate } from "@repo/core";
import { useDeleteExpense, useDeleteReceipt, useExpense, useGroups, useMe, useRestoreExpense, useUploadReceipt } from "@repo/api-client/react";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import Pencil from "lucide-react-native/icons/pencil";
import Trash2 from "lucide-react-native/icons/trash";
import { View } from "react-native";
import { errorMessage } from "@/features/format";
import { BalancePill } from "@/features/shared/BalanceTrail";
import { haptic, Avatar, Button, Card, Chip, ErrorState, Header, IconButton, ListRow, Loading, Screen, Text, toast, useColors, useConfirm } from "@/ui";
import { amountText } from "@/ui/amountFormat";
import { CategoryTile, categoryLabel } from "./CategoryTile";
import { CommentComposer, Comments } from "./Comments";
import { myNetWords, nameIn } from "./expenseText";
import { pickReceipt } from "./receipt";
import { ReceiptImage } from "./ReceiptImage";

export function ExpenseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const nav = useNavigation(); // a late success must not pop whatever screen the user moved to meanwhile
  const me = useMe().data?.id ?? "";
  const q = useExpense(id);
  const groups = useGroups().data;
  const del = useDeleteExpense();
  const restore = useRestoreExpense();
  const upload = useUploadReceipt();
  const delReceipt = useDeleteReceipt();
  const [confirm, ask] = useConfirm();
  // Cached data wins over a failed refetch (offline): only show the error when there's nothing to show.
  if (!q.data) return <Screen><Header />{q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : <Loading />}</Screen>;
  const e = q.data;
  const name = nameIn(e, me);
  const realName = (uid: string) => e.users.find((u) => u.id === uid)?.name ?? name(uid);
  // The newest failure wins: a stale one used to hide later errors (hunt #99).
  const err = [del, restore, upload, delReceipt].filter((m) => m.error).sort((a, b) => b.submittedAt - a.submittedAt)[0]?.error;
  const rows = (pick: "paidMinor" | "owedMinor") => e.shares.filter((s) => BigInt(s[pick]) > 0n);
  const net = myNetWords(e, me);
  // My groups list holds live groups I'm in: not there = deleted or I left, and every write is refused (hunt #64).
  const groupGone = !!e.groupId && !!groups && !groups.some((g) => g.id === e.groupId);
  const live = !e.deletedAt && !groupGone;
  const remove = () => del.isPending ? undefined : ask({ // slow network: a second delete would race the first (hunt #25)
    title: "Delete this expense?", message: "Balances update for everyone. You can restore it from Activity.", confirmLabel: "Delete",
    onConfirm: () => del.mutate(id, { onSuccess: (r) => { haptic.warn(); toast(r === null ? "Delete saved offline" : "Expense deleted", r === null ? undefined : { label: "Undo", onPress: () => restore.mutate(id) }); if (nav.isFocused()) router.back(); } }),
  });

  return (
    <Screen testID="expense-detail-screen" footer={live ? <CommentComposer expenseId={id} /> : undefined}>
      <Header right={live ? (
        <>
          {!e.isPayment ? <IconButton testID="expense-edit" label="Edit" onPress={() => router.push(`/expenses/${id}/edit`)}><Pencil color={c.text} size={18} /></IconButton> : null}
          <IconButton testID="expense-delete" label="Delete expense" onPress={remove}><Trash2 color={c.danger} size={18} /></IconButton>
        </>
      ) : null} />
      <CategoryTile category={e.category} payment={e.isPayment} size={56} />
      <Text variant="title1" testID="expense-title">{e.isPayment ? "Payment" : e.description}</Text>
      <Text variant="money" testID="expense-detail-amount" style={{ fontVariant: ["tabular-nums"] }}>{amountText(e.amountMinor, e.currencyCode)}</Text>
      {net.minor !== "0" && !e.isPayment ? (
        <View style={{ flexDirection: "row" }}><BalancePill m={{ currencyCode: e.currencyCode, amountMinor: net.minor }} text={`${net.label} ${amountText(net.minor, e.currencyCode)}`} /></View>
      ) : null}
      <Text variant="caption" color="textMuted">Added by {e.createdBy === me ? "you" : e.author?.name ?? name(e.createdBy)} on {shortDate(e.createdAt)}{e.deletedAt ? " · deleted" : ""}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip testID="expense-chip-date" label={shortDate(e.date)} />
        <Chip testID="expense-chip-category" label={categoryLabel(e.category)} />
        <Chip testID="expense-chip-currency" label={e.currencyCode} />
      </View>
      {e.details ? <Text testID="expense-details">{e.details}</Text> : null}
      {(["paidMinor", "owedMinor"] as const).map((k) => (
        <View key={k} style={{ gap: 8 }}>
          <Text variant="micro" color="textMuted">{k === "paidMinor" ? "Paid by" : "Owed by"}</Text>
          <Card>
            {rows(k).map((s) => (
              <ListRow key={s.userId} testID={`expense-${k === "paidMinor" ? "paid" : "owed"}-${s.userId}`} title={name(s.userId)}
                leading={<Avatar id={s.userId} name={realName(s.userId)} size={32} />}
                trailing={<Text variant="bodyStrong">{amountText(s[k], e.currencyCode)}</Text>} />
            ))}
          </Card>
        </View>
      ))}
      {e.receipt ? <ReceiptImage url={e.receipt.url} /> : null}
      {live ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button testID="receipt-upload" label={e.receipt ? "Replace receipt" : "Add receipt"} variant="secondary" loading={upload.isPending}
              onPress={async () => { const f = await pickReceipt(); if (f) upload.mutate({ expenseId: id, file: f }); }} />
          </View>
          {e.receipt ? <View style={{ flex: 1 }}><Button testID="receipt-remove" label="Remove receipt" variant="ghost" onPress={() => ask({ title: "Remove receipt?", message: "The photo is deleted. You can add a new one later.", confirmLabel: "Remove", onConfirm: () => delReceipt.mutate(id, { onSuccess: () => toast("Receipt removed") }) })} /></View> : null}
        </View>
      ) : groupGone ? (
        <Text testID="expense-readonly" color="textMuted">This group was deleted or you left it, so this expense is read-only.</Text>
      ) : (
        <Button testID="expense-restore" label="Restore expense" variant="secondary" loading={restore.isPending} onPress={() => restore.mutate(id)} />
      )}
      {err ? <Text testID="expense-detail-error" color="danger">{errorMessage(err)}</Text> : null}
      <Comments expenseId={id} me={me} />
      {confirm}
    </Screen>
  );
}

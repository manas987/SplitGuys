import { useDeleteExpense, useDeleteReceipt, useExpense, useMe, useRestoreExpense, useUploadReceipt } from "@repo/api-client/react";
import { router, useLocalSearchParams } from "expo-router";
import { Pencil, Receipt } from "lucide-react-native";
import { View } from "react-native";
import { errorMessage } from "@/features/format";
import { Amount, Avatar, Button, Card, Chip, ErrorState, Header, IconButton, ListRow, Loading, Screen, Text, radius, useColors } from "@/ui";
import { amountText } from "@/ui/amountFormat";
import { Comments } from "./Comments";
import { categoryLabel } from "./ExpenseRow";
import { nameIn } from "./expenseText";
import { pickReceipt } from "./receipt";
import { ReceiptImage } from "./ReceiptImage";

export function ExpenseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const me = useMe().data?.id ?? "";
  const q = useExpense(id);
  const del = useDeleteExpense();
  const restore = useRestoreExpense();
  const upload = useUploadReceipt();
  const delReceipt = useDeleteReceipt();
  if (q.isPending) return <Loading />;
  if (q.error) return <Screen><Header /><ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /></Screen>;
  const e = q.data;
  const name = nameIn(e, me);
  const err = del.error ?? restore.error ?? upload.error ?? delReceipt.error;
  const rows = (pick: "paidMinor" | "owedMinor") => e.shares.filter((s) => BigInt(s[pick]) > 0n);

  return (
    <Screen testID="expense-detail-screen">
      <Header right={!e.isPayment && !e.deletedAt ? (
        <IconButton testID="expense-edit" label="Edit" onPress={() => router.push(`/expenses/${id}/edit`)}><Pencil color={c.text} size={18} /></IconButton>
      ) : null} />
      <View style={{ width: 56, height: 56, borderRadius: radius.md, backgroundColor: c.bgSubtle, alignItems: "center", justifyContent: "center" }}>
        <Receipt color={c.textMuted} size={24} />
      </View>
      <Text variant="title1" testID="expense-title">{e.isPayment ? "Payment" : e.description}</Text>
      <Amount minor={e.amountMinor} currencyCode={e.currencyCode} variant="display" testID="expense-detail-amount" />
      <Text variant="caption" color="textMuted">Added by {name(e.createdBy)} on {e.createdAt.slice(0, 10)}{e.deletedAt ? " · deleted" : ""}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip testID="expense-chip-date" label={e.date} onPress={() => {}} />
        <Chip testID="expense-chip-category" label={categoryLabel(e.category)} onPress={() => {}} />
        <Chip testID="expense-chip-currency" label={e.currencyCode} onPress={() => {}} />
      </View>
      {e.details ? <Text testID="expense-details">{e.details}</Text> : null}
      {(["paidMinor", "owedMinor"] as const).map((k) => (
        <View key={k} style={{ gap: 8 }}>
          <Text variant="micro" color="textMuted">{k === "paidMinor" ? "Paid by" : "Owed by"}</Text>
          <Card>
            {rows(k).map((s) => (
              <ListRow key={s.userId} testID={`expense-${k === "paidMinor" ? "paid" : "owed"}-${s.userId}`} title={name(s.userId)}
                leading={<Avatar id={s.userId} name={name(s.userId)} size={32} />}
                trailing={<Text variant="bodyStrong">{amountText(s[k], e.currencyCode)}</Text>} />
            ))}
          </Card>
        </View>
      ))}
      {e.receipt ? <ReceiptImage url={e.receipt.url} /> : null}
      {!e.deletedAt ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button testID="receipt-upload" label={e.receipt ? "Replace receipt" : "Add receipt"} variant="secondary" loading={upload.isPending}
              onPress={async () => { const f = await pickReceipt(); if (f) upload.mutate({ expenseId: id, file: f }); }} />
          </View>
          {e.receipt ? <View style={{ flex: 1 }}><Button testID="receipt-remove" label="Remove receipt" variant="ghost" onPress={() => delReceipt.mutate(id)} /></View> : null}
        </View>
      ) : null}
      {err ? <Text testID="expense-detail-error" color="danger">{errorMessage(err)}</Text> : null}
      {e.deletedAt ? (
        <Button testID="expense-restore" label="Restore expense" variant="secondary" loading={restore.isPending} onPress={() => restore.mutate(id)} />
      ) : (
        <Button testID="expense-delete" label="Delete expense" variant="danger" loading={del.isPending} onPress={() => del.mutate(id)} />
      )}
      <Comments expenseId={id} me={me} />
    </Screen>
  );
}

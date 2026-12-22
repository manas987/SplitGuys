import { shortDate } from "@repo/core";
import type { Expense } from "@repo/api-client";
import { retryWrite, useDeleteExpense, useRestoreExpense, type PendingExpense } from "@repo/api-client/react";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { errorMessage } from "@/features/format";
import { Amount, ListRow, SwipeToDelete, Text, toast } from "@/ui";
import { amountText } from "@/ui/amountFormat";
import { CategoryTile } from "./CategoryTile";
import { expenseMeta, myNetWords } from "./expenseText";

export { categoryLabel } from "./CategoryTile";

/** groupName: set on cross-group lists (All expenses) so each row names its group. */
export function ExpenseRow({ e, me, groupName }: { e: Expense; me: string; groupName?: string }) {
  const net = myNetWords(e, me);
  const qc = useQueryClient();
  const p = "pendingKey" in e ? (e as PendingExpense) : null;
  const onPress = p ? (p.failed ? () => retryWrite(qc, p.pendingKey) : undefined) : () => router.push(`/expenses/${e.id}`);
  const del = useDeleteExpense();
  const restore = useRestoreExpense();
  const remove = () => del.mutate(e.id, {
    onSuccess: (r) => toast(r === null ? "Delete saved offline" : `${e.isPayment ? "Payment" : "Expense"} deleted`, r === null ? undefined : { label: "Undo", onPress: () => restore.mutate(e.id) }),
    onError: (err) => toast(errorMessage(err) ?? "Couldn't delete"),
  });
  return (
    <SwipeToDelete testID={`expense-swipe-delete-${e.description}`} enabled={!p && !e.deletedAt} onDelete={remove}>
    <ListRow
      testID={`expense-row-${e.description}`}
      title={e.isPayment ? "Payment" : e.description}
      meta={`${shortDate(e.date)}${groupName ? ` · ${groupName}` : ""} · ${expenseMeta(e, me)}${e.deletedAt ? " · deleted" : ""}`}
      onPress={onPress}
      leading={<View style={{ opacity: e.deletedAt ? 0.4 : e.isPayment ? 0.7 : 1 }}><CategoryTile category={e.category} payment={e.isPayment} /></View>}
      trailing={
        e.isPayment && net.minor === "0" ? null : (
          <View style={{ alignItems: "flex-end", opacity: e.deletedAt ? 0.4 : 1 }}>{/* deleted: no longer counts */}
            <Text variant="caption" color="textMuted">{net.label}</Text>
            {net.minor === "0" ? null : e.isPayment
              ? <Text variant="caption" color="settled">{amountText(net.minor.replace("-", ""), e.currencyCode)}</Text>
              : <Amount minor={net.minor} currencyCode={e.currencyCode} variant="caption" />}
            {p && !p.failed ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <ActivityIndicator size={10} />
                <Text variant="caption" color="textMuted">Saving</Text>
              </View>
            ) : null}
            {p?.failed ? <Text variant="caption" color="owe">Couldn't save · tap to retry</Text> : null}
          </View>
        )
      }
    />
    </SwipeToDelete>
  );
}

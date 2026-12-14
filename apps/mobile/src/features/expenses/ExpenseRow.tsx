import type { Expense } from "@repo/api-client";
import { dismissWrite, type PendingExpense, usePendingExpenses } from "@repo/api-client/react";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { shortDate } from "@/features/dates";
import { Amount, ListRow, Text } from "@/ui";
import { amountText } from "@/ui/amountFormat";
import { CategoryTile } from "./CategoryTile";
import { expenseMeta, myNetWords } from "./expenseText";

export { categoryLabel } from "./CategoryTile";

/** Saved expenses plus adds the server hasn't confirmed yet, newest date first (pending above same-day rows). */
export function useWithPending(saved: Expense[], only: { groupId?: string; friendId?: string }): Expense[] {
  const pending = usePendingExpenses(only);
  const ids = new Set(saved.map((e) => e.id));
  return [...pending.filter((e) => !ids.has(e.id)), ...saved].sort((a, b) => b.date.localeCompare(a.date));
}

export function ExpenseRow({ e, me }: { e: Expense; me: string }) {
  const net = myNetWords(e);
  const qc = useQueryClient();
  const p = "pendingKey" in e ? (e as PendingExpense) : null;
  const onPress = p ? (p.failed ? () => dismissWrite(qc, p.pendingKey) : undefined) : () => router.push(`/expenses/${e.id}`);
  return (
    <ListRow
      testID={`expense-row-${e.description}`}
      title={e.isPayment ? "Payment" : e.description}
      meta={`${shortDate(e.date)} · ${expenseMeta(e, me)}${e.deletedAt ? " · deleted" : ""}`}
      onPress={onPress}
      leading={<View style={{ opacity: e.isPayment ? 0.7 : 1 }}><CategoryTile category={e.category} payment={e.isPayment} /></View>}
      trailing={
        e.isPayment && net.minor === "0" ? null : (
          <View style={{ alignItems: "flex-end" }}>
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
            {p?.failed ? <Text variant="caption" color="owe">Couldn't save · tap to dismiss</Text> : null}
          </View>
        )
      }
    />
  );
}

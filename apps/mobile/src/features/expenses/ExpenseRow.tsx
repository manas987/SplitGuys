import type { Expense } from "@repo/api-client";
import { router } from "expo-router";
import { View } from "react-native";
import { shortDate } from "@/features/dates";
import { Amount, ListRow, Text } from "@/ui";
import { CategoryTile } from "./CategoryTile";
import { expenseMeta, myNetWords } from "./expenseText";

export { categoryLabel } from "./CategoryTile";

export function ExpenseRow({ e, me }: { e: Expense; me: string }) {
  const net = myNetWords(e);
  return (
    <ListRow
      testID={`expense-row-${e.description}`}
      title={e.isPayment ? "Payment" : e.description}
      meta={`${shortDate(e.date)} · ${expenseMeta(e, me)}${e.deletedAt ? " · deleted" : ""}`}
      onPress={() => router.push(`/expenses/${e.id}`)}
      leading={<View style={{ opacity: e.isPayment ? 0.7 : 1 }}><CategoryTile category={e.category} payment={e.isPayment} /></View>}
      trailing={
        e.isPayment ? null : (
          <View style={{ alignItems: "flex-end" }}>
            <Text variant="caption" color="textMuted">{net.label}</Text>
            {net.minor !== "0" ? <Amount minor={net.minor} currencyCode={e.currencyCode} variant="caption" /> : null}
          </View>
        )
      }
    />
  );
}

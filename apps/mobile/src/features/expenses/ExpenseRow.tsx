import type { Expense } from "@repo/api-client";
import { CATEGORIES } from "@repo/core";
import { router } from "expo-router";
import { HandCoins, Receipt } from "lucide-react-native";
import { View } from "react-native";
import { Amount, ListRow, Text, radius, useColors } from "@/ui";
import { expenseMeta, myNetWords } from "./expenseText";

export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? "General";

export function ExpenseRow({ e, me }: { e: Expense; me: string }) {
  const c = useColors();
  const net = myNetWords(e);
  const Icon = e.isPayment ? HandCoins : Receipt;
  return (
    <ListRow
      testID={`expense-row-${e.description}`}
      title={e.isPayment ? "Payment" : e.description}
      meta={`${e.date.slice(5).replace("-", "/")} · ${expenseMeta(e, me)}${e.deletedAt ? " · deleted" : ""}`}
      onPress={() => router.push(`/expenses/${e.id}`)}
      leading={
        <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: c.bgSubtle, alignItems: "center", justifyContent: "center", opacity: e.isPayment ? 0.6 : 1 }}>
          <Icon color={c.textMuted} size={18} />
        </View>
      }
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

import { useLocalSearchParams } from "expo-router";
import { ExpenseFormScreen } from "@/features/expenses/ExpenseFormScreen";

export default function NewExpense() {
  const { groupId, friendId } = useLocalSearchParams<{ groupId?: string; friendId?: string }>();
  return <ExpenseFormScreen initial={{ groupId: groupId ?? null, friendIds: friendId ? [friendId] : [] }} />;
}

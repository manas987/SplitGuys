import { useExpense, useMe } from "@repo/api-client/react";
import { useLocalSearchParams } from "expo-router";
import { ExpenseFormScreen } from "@/features/expenses/ExpenseFormScreen";
import { Loading } from "@/ui";

export default function EditExpense() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = useExpense(id);
  const me = useMe().data;
  if (!e.data || !me) return <Loading />;
  const friendIds = e.data.groupId ? [] : e.data.users.map((u) => u.id).filter((u) => u !== me.id);
  return <ExpenseFormScreen expense={e.data} initial={{ groupId: e.data.groupId, friendIds }} />;
}

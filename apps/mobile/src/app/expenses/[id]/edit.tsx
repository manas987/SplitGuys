import { useExpense, useMe, useWithQueuedEdit } from "@repo/api-client/react";
import { useLocalSearchParams } from "expo-router";
import { ExpenseFormScreen } from "@/features/expenses/ExpenseFormScreen";
import { errorMessage } from "@/features/format";
import { ErrorState, Header, Loading, Screen } from "@/ui";

export default function EditExpense() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = useWithQueuedEdit(useExpense(id), id); // a second edit builds on my queued one (hunt #27)
  const me = useMe().data;
  if (!e.data || !me)
    return <Screen><Header close title="Edit expense" />{e.error ? <ErrorState message={errorMessage(e.error) ?? "Couldn't load this expense."} onRetry={() => e.refetch()} /> : <Loading />}</Screen>;
  const friendIds = e.data.groupId ? [] : e.data.users.map((u) => u.id).filter((u) => u !== me.id);
  return <ExpenseFormScreen expense={e.data} initial={{ groupId: e.data.groupId, friendIds }} />;
}

import { useActivity, useMe, useRestoreExpense } from "@repo/api-client/react";
import { router } from "expo-router";
import { FlatList, RefreshControl, View } from "react-native";
import { activityText, effectText, errorMessage } from "@/features/format";
import { Avatar, Button, Empty, ErrorState, ListRow, Loading, Screen, Text, useColors } from "@/ui";

export function ActivityScreen() {
  const me = useMe().data?.id ?? "";
  const q = useActivity();
  const restore = useRestoreExpense();
  const c = useColors();
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Screen testID="activity-screen" scroll={false}>
      <Text variant="title1">Activity</Text>
      {q.isPending ? <Loading /> : q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : (
        <FlatList
          testID="activity-list"
          data={items}
          keyExtractor={(a) => a.id}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={c.textMuted} />}
          onEndReachedThreshold={0.5}
          onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
          renderItem={({ item: a }) => {
            const eff = effectText(a);
            return (
              <View>
                <ListRow testID="activity-item" title={activityText(a, me)} meta={new Date(a.createdAt).toLocaleString()}
                  leading={<Avatar id={a.actor.id} name={a.actor.name} size={36} />}
                  titleLines={2}
                  trailing={eff ? <Text variant="caption" color={eff.tone} style={{ maxWidth: "40%", textAlign: "right" }}>{eff.text}</Text> : null}
                  onPress={a.expenseId && a.type !== "expense_deleted" ? () => router.push(`/expenses/${a.expenseId}`) : undefined} />
                {a.type === "expense_deleted" && a.expenseId ? (
                  <View style={{ paddingHorizontal: 16, paddingBottom: 8, alignItems: "flex-start" }}>
                    <Button testID="activity-restore" label="Restore" variant="secondary" onPress={() => restore.mutate(a.expenseId!)} />
                  </View>
                ) : null}
              </View>
            );
          }}
          ListEmptyComponent={<Empty text="Nothing yet. Add an expense to get started." />}
          ListFooterComponent={q.isFetchingNextPage ? <Loading /> : <View style={{ height: 100 }} />}
        />
      )}
    </Screen>
  );
}

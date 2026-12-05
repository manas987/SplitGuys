import type { Activity } from "@repo/api-client";
import { useActivity, useGroups, useMe, useRestoreExpense } from "@repo/api-client/react";
import { router } from "expo-router";
import HandCoins from "lucide-react-native/icons/hand-coins";
import MessageCircle from "lucide-react-native/icons/message-circle";
import Receipt from "lucide-react-native/icons/receipt";
import Users from "lucide-react-native/icons/users";
import { ActivityIndicator, RefreshControl, SectionList, View } from "react-native";
import { groupByDay, relativeTime } from "@/features/dates";
import { activityText, effectText, errorMessage } from "@/features/format";
import { Avatar, Button, Empty, ErrorState, ListRow, Loading, Screen, Text, useColors } from "@/ui";

function TypeBadge({ t }: { t: Activity["type"] }) {
  const c = useColors();
  const Icon = t === "comment_created" ? MessageCircle : t === "payment_created" ? HandCoins : t.startsWith("expense") ? Receipt : Users;
  return (
    <View style={{ position: "absolute", right: -4, bottom: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" }}>
      <Icon color={c.textMuted} size={12} />
    </View>
  );
}

export function ActivityScreen() {
  const c = useColors();
  const me = useMe().data?.id ?? "";
  const q = useActivity();
  const groups = useGroups().data ?? [];
  const restore = useRestoreExpense();
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const groupName = (id: string | null) => (id ? groups.find((g) => g.id === id)?.name : undefined);
  return (
    <Screen testID="activity-screen" scroll={false}>
      <Text variant="title1">Activity</Text>
      {q.isPending ? <Loading rows={5} /> : q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : (
        <SectionList
          testID="activity-list"
          sections={groupByDay(items)}
          keyExtractor={(a) => a.id}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
          style={{ marginHorizontal: -16 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={c.textMuted} />}
          onEndReachedThreshold={0.5}
          onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
          renderSectionHeader={({ section }) => <Text variant="micro" color="textMuted" style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>{section.title}</Text>}
          renderItem={({ item: a }) => {
            const eff = effectText(a);
            const meta = [eff?.text, groupName(a.groupId), relativeTime(a.createdAt)].filter(Boolean).join(" · ");
            return (
              <View>
                <ListRow testID="activity-item" title={activityText(a, me)} titleLines={2}
                  below={<Text variant="caption" color={eff?.tone ?? "textMuted"} numberOfLines={2}>{meta}</Text>}
                  leading={<View><Avatar id={a.actor.id} name={a.actor.name} size={36} /><TypeBadge t={a.type} /></View>}
                  onPress={a.expenseId && a.type !== "expense_deleted" ? () => router.push(`/expenses/${a.expenseId}`) : undefined} />
                {a.type === "expense_deleted" && a.expenseId ? (
                  <View style={{ paddingHorizontal: 16, paddingBottom: 8, paddingLeft: 64, alignItems: "flex-start" }}>
                    <Button testID="activity-restore" label="Restore" variant="secondary" size="sm" onPress={() => restore.mutate(a.expenseId!)} />
                  </View>
                ) : null}
              </View>
            );
          }}
          ListEmptyComponent={<Empty art title="Nothing yet" text="Expenses, payments and comments show up here."
            action={{ testID: "activity-empty-add", label: "Add an expense", onPress: () => router.push("/expenses/new") }} />}
          ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={c.textMuted} style={{ padding: 16 }} /> : <View style={{ height: 120 }} />}
        />
      )}
    </Screen>
  );
}

import { ACTIVITY_FILTERS, type ActivityFilter, activityMatches, activityText, groupByDay, relativeTime, restorableIds } from "@repo/core";
import type { Activity } from "@repo/api-client";
import { useActivity, useGroups, useMe, useRestoreExpense } from "@repo/api-client/react";
import { router } from "expo-router";
import HandCoins from "lucide-react-native/icons/hand-coins";
import MessageCircle from "lucide-react-native/icons/message-circle";
import Receipt from "lucide-react-native/icons/receipt";
import Users from "lucide-react-native/icons/users";
import { useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, SectionList, View } from "react-native";
import { effectText, errorMessage } from "@/features/format";
import { Avatar, Button, Chip, Empty, ErrorState, ListRow, Loading, Screen, Text, toast, useColors, usePullRefresh } from "@/ui";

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
  const pull = usePullRefresh(q.refetch);
  const groups = useGroups().data ?? [];
  const restore = useRestoreExpense();
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const all = q.data?.pages.flatMap((p) => p.items) ?? [];
  const restorable = restorableIds(all); // newest delete of an expense nothing restored since
  const groupName = (id: string | null) => (id ? groups.find((g) => g.id === id)?.name : undefined);
  const people = new Map(groups.flatMap((g) => g.members.map((m) => [m.id, m.name] as const)));
  const items = all.filter((a) => activityMatches(filter, a.type));
  // A filter can match nothing on the loaded pages: keep loading older ones (onEndReached won't fire on an empty list).
  // Not after a failed page: the ErrorState offers a retry instead of a request loop.
  // Not while offline: each paused attempt was cancelled by the next, about once a second (hunt #76).
  const starved = !items.length && filter !== "all" && q.hasNextPage && !q.isFetchingNextPage && !q.isFetchNextPageError && q.fetchStatus !== "paused";
  const { fetchNextPage } = q;
  useEffect(() => { if (starved) void fetchNextPage(); }, [starved, fetchNextPage]);
  return (
    <Screen testID="activity-screen" scroll={false}>
      <Text variant="title1">Recent <Text variant="title1" color="textFaint">activity</Text></Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(Object.keys(ACTIVITY_FILTERS) as ActivityFilter[]).map((f) => (
          <Chip key={f} testID={`activity-filter-${f}`} label={ACTIVITY_FILTERS[f]} selected={filter === f} onPress={() => setFilter(f)} />
        ))}
      </View>
      {q.isPending ? <Loading rows={5} /> : q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : (
        <SectionList
          testID="activity-list"
          sections={groupByDay(items)}
          keyExtractor={(a) => a.id}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
          style={{ marginHorizontal: -16 }} // rows pad 16, so text lines up with the screen's 20
          refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={c.textMuted} colors={[c.text]} progressBackgroundColor={c.surface} />}
          onEndReachedThreshold={0.5}
          onEndReached={() => q.hasNextPage && !q.isFetching /* not mid-refetch: it would cancel a live update (hunt #40) */ && q.fetchNextPage()}
          renderSectionHeader={({ section }) => <Text variant="micro" color="textMuted" style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>{section.title}</Text>}
          renderItem={({ item: a }) => {
            const eff = effectText(a);
            const meta = [eff?.text, relativeTime(a.createdAt)].filter(Boolean).join(" · "); // the title names the group
            return (
              <View>
                <ListRow testID="activity-item" title={activityText(a, me, groupName(a.groupId), (id) => people.get(id))} titleLines={2}
                  below={<Text variant="caption" color={eff?.tone ?? "textMuted"} numberOfLines={2}>{meta}</Text>}
                  leading={<View><Avatar id={a.actor.id} name={a.actor.name} size={36} /><TypeBadge t={a.type} /></View>}
                  onPress={a.expenseId && a.type !== "expense_deleted" ? () => router.push(`/expenses/${a.expenseId}`) : undefined} />
                {restorable.has(a.id) && a.expenseId ? (
                  <View style={{ paddingHorizontal: 16, paddingBottom: 8, paddingLeft: 64, alignItems: "flex-start" }}>
                    <Button testID="activity-restore" label="Restore" variant="secondary" size="sm" loading={restore.isPending && restore.variables === a.expenseId}
                      onPress={() => void restore.mutateAsync(a.expenseId!).then( // per call: a second restore kept the first's toast (hunt #94)
                        () => toast("Expense restored"), (e) => toast(`Couldn't restore it: ${errorMessage(e) ?? "try again"}`))} />
                  </View>
                ) : null}
              </View>
            );
          }}
          ListEmptyComponent={filter !== "all"
            ? <Empty title={`No ${ACTIVITY_FILTERS[filter].toLowerCase()} ${q.hasNextPage ? "loaded yet" : "yet"}`} text={q.hasNextPage ? "Older activity is still loading." : "Try another filter."} />
            : <Empty title="Nothing yet" text="Expenses, payments and comments show up here."
            action={{ testID: "activity-empty-add", label: "Add an expense", onPress: () => router.push("/expenses/new") }} />}
          ListFooterComponent={<View style={{ height: 120 }}>{q.isFetchingNextPage ? <ActivityIndicator color={c.textMuted} style={{ padding: 16 }} /> : null}</View>}
        />
      )}
    </Screen>
  );
}

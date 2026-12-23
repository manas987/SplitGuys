import { searchPending, useExpenses, useGroups, useMe, useWithPending } from "@repo/api-client/react";
import { router } from "expo-router";
import Search from "lucide-react-native/icons/search";
import { useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, SectionList, View } from "react-native";
import { errorMessage, groupByMonth } from "@/features/format";
import { Empty, ErrorState, Header, Input, Loading, Screen, Text, useColors, usePullRefresh } from "@/ui";
import { ExpenseRow } from "./ExpenseRow";

// Every expense across groups and friends, newest first; rows name their group. Search runs on the server.
export function AllExpensesScreen() {
  const c = useColors();
  const me = useMe().data?.id ?? "";
  const [term, setTerm] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(term.trim()), 300); return () => clearTimeout(t); }, [term]);
  const ex = useExpenses(q ? { q } : undefined);
  const pull = usePullRefresh(ex.refetch);
  const groups = new Map((useGroups().data ?? []).map((g) => [g.id, g.name]));
  const saved = ex.data?.pages.flatMap((p) => p.items) ?? [];
  const merged = useWithPending(saved);
  const items = q ? searchPending(merged, q) : merged; // unsaved rows matched locally (hunt #35)
  const offline = !!q && ex.isPending && ex.fetchStatus === "paused";
  return (
    <Screen testID="all-expenses-screen" scroll={false}>
      <Header title="All expenses" />
      <Input testID="expense-search" label="Search expenses" hideLabel placeholder="Search expenses" value={term} onChangeText={setTerm} maxLength={100}
        autoCapitalize="none" returnKeyType="search" style={{ borderRadius: 999 }} leading={<Search color={c.textMuted} size={18} />} />
      {offline ? <Empty title="You're offline" text="Search needs a connection." /> : ex.isPending ? <Loading rows={6} /> : ex.error && !ex.data ? <ErrorState message={errorMessage(ex.error)!} onRetry={ex.refetch} /> : (
        <SectionList
          testID="all-expenses-list"
          keyboardShouldPersistTaps="handled" // the first tap on a result opens it, not just closes the keyboard (hunt #98)
          sections={groupByMonth(items)}
          keyExtractor={(e) => e.id}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          style={{ marginHorizontal: -16 }}
          refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={c.textMuted} colors={[c.text]} progressBackgroundColor={c.surface} />}
          renderSectionHeader={({ section }) => <Text variant="micro" color="textMuted" style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>{section.title}</Text>}
          renderItem={({ item }) => <ExpenseRow e={item} me={me} groupName={item.groupId ? groups.get(item.groupId) : undefined} />}
          onEndReachedThreshold={0.5}
          onEndReached={() => ex.hasNextPage && !ex.isFetching /* not mid-refetch: it would cancel a live update (hunt #40) */ && ex.fetchNextPage()}
          ListEmptyComponent={q ? <Empty testID="all-expenses-no-match" title="No matches" text={`No expenses match “${q}”.`} /> : <Empty testID="all-expenses-empty" title="No expenses yet" text="Expenses from your groups and friends show up here."
            action={{ testID: "all-expenses-add", label: "Add an expense", onPress: () => router.push("/expenses/new") }} />}
          ListFooterComponent={ex.isFetchingNextPage ? <ActivityIndicator color={c.textMuted} style={{ padding: 16 }} /> : <View style={{ height: 48 }} />}
        />
      )}
    </Screen>
  );
}

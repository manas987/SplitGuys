import { useExpenses, useGroup, useMe } from "@repo/api-client/react";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Settings } from "lucide-react-native";
import { useState } from "react";
import { SectionList, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ExpenseRow } from "@/features/expenses/ExpenseRow";
import { balanceWords, errorMessage, groupByMonth, nonZero } from "@/features/format";
import { Avatar, Button, Empty, ErrorState, IconButton, Loading, Segmented, Text, pastels, radius, space, useColors } from "@/ui";
import { GroupBalances } from "./GroupBalances";

export function GroupDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const me = useMe().data?.id ?? "";
  const g = useGroup(id);
  const ex = useExpenses({ groupId: id });
  const [tab, setTab] = useState<"expenses" | "balances">("expenses");

  if (g.isPending) return <Loading />;
  if (g.error) return <SafeAreaView style={{ flex: 1 }}><ErrorState message={errorMessage(g.error)!} onRetry={g.refetch} /></SafeAreaView>;
  const group = g.data;
  const items = ex.data?.pages.flatMap((p) => p.items) ?? [];
  const cover = pastels[group.name.length % pastels.length];

  const head = (
    <View>
      <View style={{ height: 200, backgroundColor: cover, paddingTop: 48, paddingHorizontal: space.xl, flexDirection: "row", justifyContent: "space-between" }}>
        <IconButton testID="header-back" label="Back" onPress={() => router.back()}><ArrowLeft color={c.text} size={20} /></IconButton>
        <IconButton testID="group-settings" label="Group settings" onPress={() => router.push(`/groups/${id}/settings`)}><Settings color={c.text} size={20} /></IconButton>
      </View>
      <View style={{ marginTop: -24, backgroundColor: c.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl, gap: space.md }}>
        <Text variant="title1" testID="group-name-title">{group.name}{group.deletedAt ? " (deleted)" : ""}</Text>
        <View style={{ flexDirection: "row" }}>
          {group.members.slice(0, 6).map((m, i) => <View key={m.id} style={{ marginLeft: i ? -8 : 0 }}><Avatar id={m.id} name={m.name} size={32} /></View>)}
        </View>
        {nonZero(group.myBalances).map((m) => (
          <Text key={m.currencyCode} testID={`group-my-balance-${m.currencyCode}`} color={BigInt(m.amountMinor) > 0n ? "owed" : "owe"}>{balanceWords(m)} overall</Text>
        ))}
        {!nonZero(group.myBalances).length ? <Text color="settled" testID="group-my-balance">You are settled up</Text> : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Button testID="group-settle" label="Settle up" variant="secondary" onPress={() => router.push({ pathname: "/settle", params: { groupId: id } })} /></View>
          <View style={{ flex: 1 }}><Button testID="group-add-expense" label="Add expense" onPress={() => router.push({ pathname: "/expenses/new", params: { groupId: id } })} /></View>
        </View>
        <Segmented testID="group-seg" value={tab} onChange={setTab} options={[{ value: "expenses", label: "Expenses" }, { value: "balances", label: "Balances" }]} />
        {tab === "balances" ? <GroupBalances group={group} me={me} /> : null}
      </View>
    </View>
  );

  return (
    <SectionList
      testID="group-detail-screen"
      style={{ backgroundColor: c.bg }}
      sections={tab === "expenses" ? groupByMonth(items) : []}
      keyExtractor={(e) => e.id}
      ListHeaderComponent={head}
      renderSectionHeader={({ section }) => (
        <Text variant="micro" color="textMuted" style={{ paddingHorizontal: space.xl, paddingVertical: 8, backgroundColor: c.bg }}>{section.title}</Text>
      )}
      renderItem={({ item }) => <View style={{ paddingHorizontal: 4 }}><ExpenseRow e={item} me={me} /></View>}
      onEndReached={() => ex.hasNextPage && !ex.isFetchingNextPage && ex.fetchNextPage()}
      ListEmptyComponent={tab === "expenses" ? (ex.isPending ? <Loading /> : <Empty testID="group-expenses-empty" text="No expenses yet." />) : undefined}
      ListFooterComponent={ex.isFetchingNextPage ? <Loading /> : <View style={{ height: 80 }} />}
    />
  );
}

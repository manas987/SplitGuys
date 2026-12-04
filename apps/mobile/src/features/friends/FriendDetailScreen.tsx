import { useExpenses, useFriend, useMe, useRemoveFriend } from "@repo/api-client/react";
import { router, useLocalSearchParams } from "expo-router";
import { FlatList, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ExpenseRow } from "@/features/expenses/ExpenseRow";
import { balanceWords, errorMessage, nonZero } from "@/features/format";
import { Avatar, Button, Card, Empty, ErrorState, Header, ListRow, Loading, Text, space, useColors } from "@/ui";

export function FriendDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const me = useMe().data?.id ?? "";
  const f = useFriend(id);
  const ex = useExpenses({ friendId: id });
  const remove = useRemoveFriend();
  if (f.isPending) return <Loading />;
  if (f.error) return <SafeAreaView style={{ flex: 1 }}><ErrorState message={errorMessage(f.error)!} onRetry={f.refetch} /></SafeAreaView>;
  const { user, balances, groups } = f.data;
  const nz = nonZero(balances);
  const items = ex.data?.pages.flatMap((p) => p.items) ?? [];

  const head = (
    <View style={{ padding: space.xl, gap: space.lg }}>
      <Header title="" />
      <View style={{ alignItems: "center", gap: 8 }}>
        <Avatar id={user.id} name={user.name} size={88} />
        <Text variant="title1" testID="friend-name">{user.name}</Text>
        <Text variant="caption" color="textMuted">{user.email}{user.status === "invited" ? " · invited" : ""}</Text>
        {nz.map((m) => (
          <Text key={m.currencyCode} testID={`friend-balance-${m.currencyCode}`} variant="title3" color={BigInt(m.amountMinor) > 0n ? "owed" : "owe"}>
            {balanceWords(m).replace("you are owed", `${user.name} owes you`).replace("you owe", `you owe ${user.name}`)}
          </Text>
        ))}
        {!nz.length ? <Text color="settled" testID="friend-balance">settled up</Text> : null}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Button testID="friend-settle" label="Settle up" variant="secondary" disabled={!nz.length}
          onPress={() => router.push({ pathname: "/settle", params: { friendId: id } })} /></View>
        <View style={{ flex: 1 }}><Button testID="friend-add-expense" label="Add expense"
          onPress={() => router.push({ pathname: "/expenses/new", params: { friendId: id } })} /></View>
      </View>
      {groups.length ? (
        <Card>
          {groups.map((g) => (
            <ListRow key={g.groupId ?? "none"} testID={`friend-group-${g.groupName ?? "non-group"}`} title={g.groupName ?? "Non-group expenses"}
              meta={nonZero(g.balances).map(balanceWords).join(" · ") || "settled up"}
              onPress={g.groupId ? () => router.push(`/groups/${g.groupId}`) : undefined} />
          ))}
        </Card>
      ) : null}
      <Text variant="micro" color="textMuted">Shared expenses</Text>
    </View>
  );

  return (
    <FlatList
      testID="friend-detail-screen"
      style={{ backgroundColor: c.bg }}
      data={items}
      keyExtractor={(e) => e.id}
      ListHeaderComponent={head}
      renderItem={({ item }) => <ExpenseRow e={item} me={me} />}
      onEndReached={() => ex.hasNextPage && !ex.isFetchingNextPage && ex.fetchNextPage()}
      ListEmptyComponent={ex.isPending ? <Loading /> : <Empty text="No shared expenses." />}
      ListFooterComponent={
        <View style={{ padding: space.xl }}>
          {remove.error ? <Text color="danger" testID="friend-remove-error">{errorMessage(remove.error)}</Text> : null}
          <Button testID="friend-remove" label="Remove friend" variant="danger" onPress={() => remove.mutate(id, { onSuccess: () => router.back() })} />
        </View>
      }
    />
  );
}

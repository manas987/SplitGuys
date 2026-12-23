import { nonZero, userMeta } from "@repo/core";
import { useExpenses, useWithPending, useFriend, useMe, useRemoveFriend, useAddFriend } from "@repo/api-client/react";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import UserMinus from "lucide-react-native/icons/user-minus";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ExpenseRow } from "@/features/expenses/ExpenseRow";
import { balanceWords, errorMessage } from "@/features/format";
import { BalanceHero } from "@/features/shared/BalanceTrail";
import { Avatar, Button, Card, Empty, ErrorState, Header, IconButton, ListRow, Loading, Text, space, toast, useColors, useConfirm, usePullRefresh } from "@/ui";
import { OfflineBanner, PendingWrites } from "@/ui/SyncStatus";

export function FriendDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const nav = useNavigation(); // a late success must not pop whatever screen the user moved to meanwhile
  const me = useMe().data?.id ?? "";
  const f = useFriend(id);
  const ex = useExpenses({ friendId: id });
  const pull = usePullRefresh(f.refetch, ex.refetch);
  const items = useWithPending(ex.data?.pages.flatMap((p) => p.items) ?? [], { friendId: id });
  const remove = useRemoveFriend();
  const befriend = useAddFriend();
  const [confirm, ask] = useConfirm();
  const user = f.data?.user;

  // Fixed header: never scrolls under the status bar; destructive action lives here, not at the end of the feed.
  const top = (
    <View style={{ paddingHorizontal: space.xl, paddingTop: space.xl, paddingBottom: space.sm }}>
      <Header right={user && user.status !== "deleted" && f.data?.isFriend !== false ? (
        <IconButton testID="friend-remove" label="Remove friend" onPress={() => ask({
          title: `Remove ${user.name}?`, message: "Shared expenses stay. You can add them again later.", confirmLabel: "Remove",
          // The error toasts too: the inline one sits in the list header, possibly scrolled off (hunt #99).
          onConfirm: () => remove.mutate(id, { onSuccess: () => { toast(`${user.name} removed`); if (nav.isFocused()) router.back(); }, onError: (e) => toast(errorMessage(e) ?? "Couldn't remove them.") }),
        })}><UserMinus color={c.danger} size={20} /></IconButton>
      ) : null} />
    </View>
  );

  // Just removed: the refetch 404s while we navigate back; keep the last view instead of flashing "Not found" (hunt #99).
  if ((f.isPending || f.error) && !(remove.isSuccess && f.data)) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top"]}>
        {top}
        {f.error ? <ErrorState message={errorMessage(f.error)!} onRetry={f.refetch} /> : <View style={{ paddingHorizontal: 4 }}><Loading /></View>}
      </SafeAreaView>
    );
  }
  const { balances, groups } = f.data;
  const nz = nonZero(balances);
  // Opposite debts in two groups net to zero overall but are each still owed (hunt #7).
  const owedInGroups = groups.some((g) => nonZero(g.balances).length > 0);

  const head = (
    <View style={{ paddingHorizontal: space.xl - 4, paddingBottom: space.sm, gap: space.lg }}>
      <View style={{ alignItems: "center", gap: 8 }}>
        <Avatar id={user!.id} name={user!.name} size={88} />
        <Text variant="title1" testID="friend-name">{user!.name}</Text>
        <Text variant="caption" color="textMuted">{userMeta(user!)}</Text>
        <View style={{ alignItems: "center", gap: 6 }}>
          {nz.map((m) => (
            <BalanceHero center key={m.currencyCode} m={m} testID={`friend-balance-${m.currencyCode}`}
              label={BigInt(m.amountMinor) > 0n ? `${user!.name} owes you` : `you owe ${user!.name}`} />
          ))}
        </View>
        {!nz.length ? <Text color={owedInGroups ? "textMuted" : "settled"} testID="friend-balance">{owedInGroups ? "Even overall" : "All settled up"}</Text> : null}
      </View>
      {user!.status === "deleted" ? null : <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Button testID="friend-settle" label="Settle up" variant="secondary" disabled={!nz.length && !owedInGroups}
          onPress={() => router.push({ pathname: "/settle", params: { friendId: id } })} /></View>
        {/* Only a co-member (not a friend): friend-only actions would fail; offer to add them instead (hunt #92). */}
        {f.data?.isFriend === false ? (
          <View style={{ flex: 1 }}><Button testID="friend-befriend" label="Add as friend" loading={befriend.isPending}
            onPress={() => befriend.mutate({ userId: id }, { onSuccess: () => toast(`${user!.name} added as a friend`) })} /></View>
        ) : (
          <View style={{ flex: 1 }}><Button testID="friend-add-expense" label="Add expense"
            onPress={() => router.push({ pathname: "/expenses/new", params: { friendId: id } })} /></View>
        )}
      </View>}
      {remove.error ? <Text color="danger" testID="friend-remove-error">{errorMessage(remove.error)}</Text> : null}
      {groups.length ? (
        <Card>
          {groups.map((g) => (
            <ListRow key={g.groupId ?? "none"} testID={`friend-group-${g.groupName ?? "non-group"}`} title={g.groupName ?? "Non-group expenses"}
              meta={nonZero(g.balances).map(balanceWords).join(" · ") || "settled up"}
              onPress={g.groupId ? () => router.push(`/groups/${g.groupId}`) : undefined} />
          ))}
        </Card>
      ) : null}
      <OfflineBanner />
      <PendingWrites only={{ friendId: id }} />
      <Text variant="micro" color="textMuted">Shared expenses</Text>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top"]}>
      {top}
      <FlatList
        testID="friend-detail-screen"
        data={items}
        keyExtractor={(e) => e.id}
        ListHeaderComponent={head}
        contentContainerStyle={{ paddingHorizontal: 4 }}
        refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={c.textMuted} colors={[c.text]} progressBackgroundColor={c.surface} />}
        renderItem={({ item }) => <ExpenseRow e={item} me={me} />}
        onEndReached={() => ex.hasNextPage && !ex.isFetching /* not mid-refetch: it would cancel a live update (hunt #40) */ && ex.fetchNextPage()}
        ListEmptyComponent={ex.isPending ? <Loading /> : <Empty text="No shared expenses yet." action={{ testID: "friend-empty-add", label: "Add an expense", onPress: () => router.push({ pathname: "/expenses/new", params: { friendId: id } }) }} />}
        ListFooterComponent={ex.isFetchingNextPage ? <ActivityIndicator color={c.textMuted} style={{ padding: 16 }} /> : <View style={{ height: 48 }} />}
      />
      {confirm}
    </SafeAreaView>
  );
}

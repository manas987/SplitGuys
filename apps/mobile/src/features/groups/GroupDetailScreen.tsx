import { groupTotalsLine, nonZero } from "@repo/core";
import { useExpenses, useFx, useWithPending, useGroup, useMe } from "@repo/api-client/react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, RefreshControl, SectionList, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isApiError, type Expense } from "@repo/api-client";
import { ExpenseRow } from "@/features/expenses/ExpenseRow";
import { errorMessage, groupByMonth } from "@/features/format";
import { BalanceHero } from "@/features/shared/BalanceTrail";
import { Empty, ErrorState, Loading, Text, radius, space, useColors, usePullRefresh } from "@/ui";
import { amountText } from "@/ui/amountFormat";
import { OfflineBanner, PendingWrites } from "@/ui/SyncStatus";
import { CoverButtons, GroupCover, useCoverColor } from "./GroupCover";
import { GroupFabs, useFabScroll } from "./GroupFabs";

// Animated so the floating buttons can follow the scroll on the UI thread.
const List = Animated.createAnimatedComponent(SectionList<Expense, { title: string }>);

export function GroupDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const me = useMe().data?.id ?? "";
  const g = useGroup(id);
  const ex = useExpenses({ groupId: id });
  const pull = usePullRefresh(g.refetch, ex.refetch);
  // Removed from it (403/404 on refetch): the cached copy must not stay usable (hunt #42); `held` keeps these errors.
  const group = isApiError(g.error) && (g.error.status === 403 || g.error.status === 404) ? undefined : g.data;
  const cover = useCoverColor(group?.type);
  const items = useWithPending(ex.data?.pages.flatMap((p) => p.items) ?? [], { groupId: id });
  const mine = group ? nonZero(group.myBalances) : [];
  const rates = useFx().data?.rates;
  const totals = group ? groupTotalsLine(group.totals ?? [], group.defaultCurrency, rates) : null; // ?? []: caches saved before totals existed
  const myDebts = group?.simplifiedDebts.filter((d) => d.fromUserId === me || d.toUserId === me) ?? [];
  const nameOf = (uid: string) => group?.members.find((m) => m.id === uid)?.name ?? "Someone";
  const { compact, onScroll } = useFabScroll();
  const addExpense = () => router.push({ pathname: "/expenses/new", params: { groupId: id } });

  const sheet = (body: React.ReactNode) => (
    <View style={{ marginTop: -24, backgroundColor: c.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl, gap: space.md }}>{body}</View>
  );
  const head = !group ? undefined : (
    <View>
      <GroupCover type={group.type} coverUrl={group.coverUrl} />
      {sheet(<>
        <Text variant="title1" testID="group-name-title">{group.name}{group.deletedAt ? " (deleted)" : ""}</Text>
        <View style={{ gap: 6 }}>
          {mine.map((m) => <BalanceHero key={m.currencyCode} m={m} testID={`group-my-balance-${m.currencyCode}`} label={`${BigInt(m.amountMinor) > 0n ? "you are owed" : "you owe"} overall`} />)}
        </View>
        {/* Net zero can still be debts both ways (I owe A, B owes me): "even", and Settle up stays (hunt #7). */}
        {!mine.length ? <Text color={myDebts.length ? "textMuted" : "settled"} testID="group-my-balance">{myDebts.length ? "You are even overall" : "You are settled up"}</Text> : null}
        {myDebts.length ? (
          // Splitwise-style breakdown: who I owe and who owes me in this group, amount in owe/owed colour.
          <View testID="group-my-debts" style={{ borderLeftWidth: 2, borderColor: c.border, paddingLeft: 12, gap: 4 }}>
            {myDebts.map((d, i) => {
              const iOwe = d.fromUserId === me;
              const amt = <Text color={iOwe ? "owe" : "owed"}>{amountText(d.amountMinor, d.currencyCode)}</Text>;
              return (
                <Text key={i} testID={`group-my-debt-${i}`} color="textMuted">
                  {iOwe ? <>You owe {nameOf(d.toUserId)} {amt}</> : <>{nameOf(d.fromUserId)} owes you {amt}</>}
                </Text>
              );
            })}
          </View>
        ) : null}
        {totals ? <Text variant="caption" color="textMuted" testID="group-totals">Total spent {totals.spent} · Your share {totals.mine}</Text> : null}
        {group.deletedAt ? (
          // Read-only until restored: adds and payments would only come back "Not found".
          <Text color="textMuted" testID="group-deleted-note">This group was deleted. Restore it from settings to add expenses or settle up.</Text>
        ) : null}
        <OfflineBanner />
        <PendingWrites only={{ groupId: id }} />
      </>)}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ height: insets.top, backgroundColor: cover }} />
      {!group ? (
        <View>
          <GroupCover type="other" />
          {sheet(g.error ? <ErrorState message={errorMessage(g.error)!} onRetry={g.refetch} /> : <Loading />)}
        </View>
      ) : (
        <List
          testID="group-detail-screen"
          sections={groupByMonth(items)}
          keyExtractor={(e) => e.id}
          ListHeaderComponent={head}
          stickySectionHeadersEnabled={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={c.textMuted} colors={[c.text]} progressBackgroundColor={c.surface} />}
          renderSectionHeader={({ section }) => (
            <Text variant="micro" color="textMuted" style={{ paddingHorizontal: space.xl, paddingVertical: 8, backgroundColor: c.bg }}>{section.title}</Text>
          )}
          renderItem={({ item }) => <View style={{ paddingHorizontal: 4 }}><ExpenseRow e={item} me={me} /></View>}
          onEndReached={() => ex.hasNextPage && !ex.isFetching /* not mid-refetch: it would cancel a live update (hunt #40) */ && !ex.isFetchNextPageError && ex.fetchNextPage()}
          ListEmptyComponent={ex.isPending ? <Loading /> : ex.error && !items.length ? <ErrorState message={errorMessage(ex.error)!} onRetry={ex.refetch} /> : (
            <Empty testID="group-expenses-empty" title="No expenses yet" text="Add the first expense for this group."
              action={group?.deletedAt ? undefined : { testID: "group-empty-add", label: "Add an expense", onPress: addExpense }} />
          )}
          ListFooterComponent={<View style={{ height: insets.bottom + 160 }}>{ex.isFetchingNextPage ? <ActivityIndicator color={c.textMuted} style={{ padding: 16 }} /> : null}</View>}
        />
      )}
      {group && !group.deletedAt ? (
        <GroupFabs compact={compact} onAdd={addExpense} onSettle={mine.length || myDebts.length ? () => router.push({ pathname: "/settle", params: { groupId: id } }) : undefined} />
      ) : null}
      <CoverButtons id={id} name={group && !group.deletedAt ? group.name : undefined} />
    </View>
  );
}

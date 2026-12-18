import type { Balances, Money } from "@repo/api-client";
import { useBalances, useFx, useMe } from "@repo/api-client/react";
import { combineTotals, nonZero, type Rates } from "@repo/core";
import { router } from "expo-router";
import CircleCheck from "lucide-react-native/icons/circle-check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import Users from "lucide-react-native/icons/users";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { errorMessage } from "@/features/format";
import { BalanceTrail } from "@/features/shared/BalanceTrail";
import { Amount, Avatar, type CardItem, CardList, Empty, ErrorState, IconButton, ListRow, Loading, Screen, Segmented, Text, useColors } from "@/ui";
import { amountText } from "@/ui/amountFormat";
import { OfflineBanner, PendingWrites } from "@/ui/SyncStatus";

type Row = { id: string; name: string; balances: Money[]; square?: boolean; testID: string; href: string };

/** Several currencies fold into one ≈ total in the default currency when rates are known; otherwise one exact row
 *  per currency. When both sides are non-zero, a caption shows the math. */
function Hero({ totals, to, rates }: { totals: Balances["totals"]; to?: string; rates?: Rates }) {
  const c = useColors();
  const all = totals.filter((t) => t.netMinor !== "0" || t.iOweMinor !== "0" || t.owedToMeMinor !== "0");
  const combined = to && rates ? combineTotals(all, to, rates) : null;
  const open = combined ? [combined] : all;
  const multi = open.length > 1;
  return (
    <View style={{ gap: 12 }}>
      <Text variant="micro" color="textMuted">Total balance</Text>
      {open.length ? (
        open.map((t, i) => {
          const v = BigInt(t.netMinor);
          return (
            <View key={t.currencyCode} testID={`home-total-${t.currencyCode}`}>
              <Text color="textMuted">{multi ? `${t.currencyCode} · ` : ""}{v > 0n ? "you are owed" : v < 0n ? "you owe" : "settled up"}</Text>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                {combined ? <Text variant="title1" color="textMuted">≈</Text> : null}
                <Amount testID={i === 0 ? "home-balance" : undefined} minor={t.netMinor} currencyCode={t.currencyCode} variant="display" />
              </View>
              {t.iOweMinor !== "0" && t.owedToMeMinor !== "0" ? (
                <Text variant="caption" color="textMuted">
                  {amountText(t.iOweMinor, t.currencyCode)} you owe − {amountText(t.owedToMeMinor, t.currencyCode)} owed to you
                </Text>
              ) : null}
              {combined ? <Text variant="caption" color="textFaint">Converted from {all.map((x) => x.currencyCode).join(", ")} at today’s rates</Text> : null}
            </View>
          );
        })
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <CircleCheck color={c.settled} size={30} />
          <Text variant="display" color="settled" testID="home-balance">All settled up</Text>
        </View>
      )}
    </View>
  );
}

export function HomeScreen() {
  const me = useMe();
  const q = useBalances();
  const fx = useFx();
  const [tab, setTab] = useState<"friends" | "groups">("friends");
  const [showSettled, setShowSettled] = useState(false);
  const c = useColors();

  const rows: Row[] = !q.data ? [] : tab === "friends"
    ? q.data.friends.map((f) => ({ id: f.user.id, name: f.user.name, balances: f.balances, testID: `friend-row-${f.user.name}`, href: `/friends/${f.user.id}` }))
    : q.data.groups.map((g) => ({ id: g.groupId, name: g.name, balances: g.balances, square: true, testID: `home-group-row-${g.name}`, href: `/groups/${g.groupId}` }));
  const open = rows.filter((r) => nonZero(r.balances).length);
  const settled = rows.filter((r) => !nonZero(r.balances).length);
  const Chevron = showSettled ? ChevronUp : ChevronDown;

  const row = (r: Row) => (
    <ListRow testID={r.testID} title={r.name} leading={<Avatar id={r.id} name={r.name} square={r.square} />}
      trailing={<BalanceTrail balances={r.balances} />} onPress={() => router.push(r.href as never)} />
  );
  const onboarding = tab === "friends"
    ? <Empty title="Nothing to split yet" text="Add a friend to start sharing expenses, or bring your groups over from Splitwise." action={{ testID: "home-empty-add-friend", label: "Add your first friend", onPress: () => router.push("/friends/add") }}
        secondary={{ testID: "home-empty-import", label: "Import from Splitwise", onPress: () => router.push("/import") }} />
    : <Empty title="No groups yet" text="Add a trip or flat to split costs inside it." action={{ testID: "home-empty-new-group", label: "Create a group", onPress: () => router.push("/groups/new") }}
        secondary={{ testID: "home-empty-groups-import", label: "Import from Splitwise", onPress: () => router.push("/import") }} />;

  // Card slices: open rows, then the settled toggle, then (when shown) settled rows.
  const items: CardItem[] = !q.data || !rows.length ? [] : [
    ...open.map((r) => ({ key: r.id, render: () => row(r) })),
    ...(!open.length ? [{ key: "all-settled", render: () => <Text color="textMuted" style={{ padding: 16 }}>You're all settled up.</Text> }] : []),
    ...(settled.length ? [{ key: "settled-toggle", render: () => (
      <Pressable testID="home-settled-toggle" accessibilityRole="button" onPress={() => setShowSettled(!showSettled)}
        style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 4, minHeight: 48, borderTopWidth: open.length ? 1 : 0, borderColor: c.border }}>
        <Text variant="caption" color="textMuted" style={{ fontWeight: "600" }}>{showSettled ? "Hide" : "Show"} {settled.length} settled</Text>
        <Chevron color={c.textMuted} size={16} />
      </Pressable>
    ) }] : []),
    ...(showSettled ? settled.map((r) => ({ key: r.id, render: () => row(r) })) : []),
  ];

  return (
    <Screen testID="home-screen" scroll={false}>
      <CardList items={items} refresh={{ refreshing: q.isRefetching, onRefresh: () => void q.refetch() }} header={<>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {me.data ? <Avatar id={me.data.id} name={me.data.name} size={40} /> : null}
          <Text variant="title3" style={{ flex: 1 }}>Hi, {me.data?.name.split(" ")[0] ?? "there"}</Text>
          <IconButton testID="home-friends" label="Friends" onPress={() => router.push("/friends")}><Users color={c.text} size={20} /></IconButton>
        </View>
        <OfflineBanner />
        <PendingWrites />
        {q.isPending ? <Loading /> : q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : (
          <>
            <Hero totals={q.data.totals} to={me.data?.defaultCurrency} rates={fx.data?.rates} />
            <Segmented testID="home-seg" value={tab} onChange={setTab} options={[{ value: "friends", label: "Friends" }, { value: "groups", label: "Groups" }]} />
            {!rows.length ? onboarding : null}
          </>
        )}
      </>} />
    </Screen>
  );
}

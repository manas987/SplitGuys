import type { Balances } from "@repo/api-client";
import { useBalances, useFx, useMe } from "@repo/api-client/react";
import { combineTotals, type Rates } from "@repo/core";
import { router } from "expo-router";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Users from "lucide-react-native/icons/users";
import { View } from "react-native";
import { errorMessage } from "@/features/format";
import { Amount, Avatar, Empty, ErrorState, IconButton, Loading, Screen, Text, useColors } from "@/ui";
import { amountText } from "@/ui/amountFormat";
import { OfflineBanner, PendingWrites } from "@/ui/SyncStatus";
import { HomeSection, type HomeRow } from "./HomeSection";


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
  const c = useColors();
  const refresh = { refreshing: q.isRefetching, onRefresh: () => void q.refetch() };
  const groups: HomeRow[] = q.data?.groups.map((g) => ({ id: g.groupId, name: g.name, balances: g.balances, square: true, testID: `home-group-row-${g.name}`, href: `/groups/${g.groupId}` })) ?? [];
  const friends: HomeRow[] = q.data?.friends.map((f) => ({ id: f.user.id, name: f.user.name, balances: f.balances, testID: `friend-row-${f.user.name}`, href: `/friends/${f.user.id}` })) ?? [];

  return (
    <Screen testID="home-screen" scroll={false}>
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
          {!groups.length && !friends.length ? (
            <Empty title="Nothing to split yet" text="Add a friend to start sharing expenses, or bring your groups over from Splitwise." action={{ testID: "home-empty-add-friend", label: "Add your first friend", onPress: () => router.push("/friends/add") }}
              secondary={{ testID: "home-empty-import", label: "Import from Splitwise", onPress: () => router.push("/import") }} />
          ) : (
            // Both sections share what is left under the hero; each list scrolls inside its own card.
            <View style={{ flex: 1, gap: 16, paddingBottom: 100 }}>
              <HomeSection id="groups" title="Groups" rows={groups} refresh={refresh} empty={{ text: "No groups yet. Create one", href: "/groups/new" }} />
              <HomeSection id="friends" title="Friends" rows={friends} refresh={refresh} empty={{ text: "No friends yet. Add one", href: "/friends/add" }} />
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

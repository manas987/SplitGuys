import { useBalances, useFx, useMe } from "@repo/api-client/react";
import { router } from "expo-router";
import Users from "lucide-react-native/icons/users";
import { View } from "react-native";
import { errorMessage } from "@/features/format";
import { Avatar, Empty, ErrorState, IconButton, Loading, Screen, Text, fonts, useColors } from "@/ui";
import { OfflineBanner, PendingWrites } from "@/ui/SyncStatus";
import { HomeHero } from "./HomeHero";
import { HomeSection, type HomeRow } from "./HomeSection";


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
        <Text variant="title1" style={{ flex: 1 }} numberOfLines={1}>Hi, <Text variant="title1" style={{ fontFamily: fonts.dots, letterSpacing: 0 }}>{me.data?.name.split(" ")[0] ?? "there"}</Text></Text>
        <IconButton testID="home-friends" label="Friends" onPress={() => router.push("/friends")}><Users color={c.text} size={20} /></IconButton>
      </View>
      <OfflineBanner />
      <PendingWrites />
      {q.isPending ? <Loading /> : q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : (
        <>
          <HomeHero totals={q.data.totals} to={me.data?.defaultCurrency} rates={fx.data?.rates} />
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

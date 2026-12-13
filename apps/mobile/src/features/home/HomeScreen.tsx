import type { Balances, Money } from "@repo/api-client";
import { useBalances, useMe } from "@repo/api-client/react";
import { router } from "expo-router";
import CircleCheck from "lucide-react-native/icons/circle-check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import Users from "lucide-react-native/icons/users";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { errorMessage, nonZero } from "@/features/format";
import { BalanceTrail } from "@/features/shared/BalanceTrail";
import { Amount, Avatar, Card, Empty, ErrorState, IconButton, ListRow, Loading, Screen, Segmented, Text, useColors } from "@/ui";
import { amountText } from "@/ui/amountFormat";

type Row = { id: string; name: string; balances: Money[]; square?: boolean; testID: string; href: string };

function Hero({ totals }: { totals: Balances["totals"] }) {
  const c = useColors();
  const open = totals.filter((t) => BigInt(t.netMinor) !== 0n);
  const [main, ...rest] = open;
  // Only non-zero tiles, each naming its currency.
  const tiles = totals.flatMap((t) => ([["you owe", t.iOweMinor, c.oweBg, "owe"], ["you are owed", t.owedToMeMinor, c.owedBg, "owed"]] as const)
    .filter(([, v]) => BigInt(v) !== 0n).map(([label, v, bg, tone]) => ({ key: `${t.currencyCode}-${tone}`, code: t.currencyCode, label, v, bg, tone })));
  return (
    <View style={{ gap: 12 }}>
      <Text variant="micro" color="textMuted">Total balance</Text>
      {main ? (
        <View>
          <Text color="textMuted">{BigInt(main.netMinor) > 0n ? "you are owed" : "you owe"}</Text>
          <Amount testID="home-balance" minor={main.netMinor} currencyCode={main.currencyCode} variant="display" />
          {rest.map((t) => (
            <Text key={t.currencyCode} variant="caption" color={BigInt(t.netMinor) > 0n ? "owed" : "owe"}>
              {BigInt(t.netMinor) > 0n ? "you are owed" : "you owe"} {amountText(t.netMinor, t.currencyCode)}
            </Text>
          ))}
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <CircleCheck color={c.settled} size={30} />
          <Text variant="display" color="settled" testID="home-balance">All settled up</Text>
        </View>
      )}
      {tiles.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {tiles.map((t) => (
            <View key={t.key} testID={`home-total-${t.key}`} style={{ flexGrow: 1, flexBasis: "45%", backgroundColor: t.bg, borderRadius: 16, padding: 14 }}>
              <Text variant="caption" color="textMuted">{t.label} · {t.code}</Text>
              <Text variant="title3" color={t.tone}>{amountText(t.v, t.code)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function HomeScreen() {
  const me = useMe();
  const q = useBalances();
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
    <ListRow key={r.id} testID={r.testID} title={r.name} leading={<Avatar id={r.id} name={r.name} square={r.square} />}
      trailing={<BalanceTrail balances={r.balances} />} onPress={() => router.push(r.href as never)} />
  );
  const onboarding = tab === "friends"
    ? <Empty title="Nothing to split yet" text="Add a friend to start sharing expenses, or bring your groups over from Splitwise." action={{ testID: "home-empty-add-friend", label: "Add your first friend", onPress: () => router.push("/friends/add") }}
        secondary={{ testID: "home-empty-import", label: "Import from Splitwise", onPress: () => router.push("/import") }} />
    : <Empty title="No groups yet" text="Add a trip or flat to split costs inside it." action={{ testID: "home-empty-new-group", label: "Create a group", onPress: () => router.push("/groups/new") }}
        secondary={{ testID: "home-empty-groups-import", label: "Import from Splitwise", onPress: () => router.push("/import") }} />;

  return (
    <Screen testID="home-screen" refresh={{ refreshing: q.isRefetching, onRefresh: () => void q.refetch() }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {me.data ? <Avatar id={me.data.id} name={me.data.name} size={40} /> : null}
        <Text variant="title3" style={{ flex: 1 }}>Hi, {me.data?.name.split(" ")[0] ?? "there"}</Text>
        <IconButton testID="home-friends" label="Friends" onPress={() => router.push("/friends")}><Users color={c.text} size={20} /></IconButton>
      </View>
      {q.isPending ? <Loading /> : q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : (
        <>
          <Hero totals={q.data.totals} />
          <Segmented testID="home-seg" value={tab} onChange={setTab} options={[{ value: "friends", label: "Friends" }, { value: "groups", label: "Groups" }]} />
          {!rows.length ? onboarding : (
            <Card>
              {open.map(row)}
              {!open.length ? <Text color="textMuted" style={{ padding: 16 }}>You're all settled up.</Text> : null}
              {settled.length ? (
                <Pressable testID="home-settled-toggle" accessibilityRole="button" onPress={() => setShowSettled(!showSettled)}
                  style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 4, minHeight: 48, borderTopWidth: open.length ? 1 : 0, borderColor: c.border }}>
                  <Text variant="caption" color="textMuted" style={{ fontWeight: "600" }}>{showSettled ? "Hide" : "Show"} {settled.length} settled</Text>
                  <Chevron color={c.textMuted} size={16} />
                </Pressable>
              ) : null}
              {showSettled ? settled.map(row) : null}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

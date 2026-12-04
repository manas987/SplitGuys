import type { Balances, Money } from "@repo/api-client";
import { useBalances, useMe } from "@repo/api-client/react";
import { router } from "expo-router";
import { UserPlus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { balanceWords, errorMessage, nonZero } from "@/features/format";
import { Amount, Avatar, Card, ErrorState, IconButton, ListRow, Loading, Screen, Segmented, Text, useColors } from "@/ui";
import { amountText } from "@/ui/amountFormat";

type Row = { id: string; name: string; balances: Money[]; square?: boolean; testID: string; href: string };

function Hero({ totals }: { totals: Balances["totals"] }) {
  const c = useColors();
  const main = totals.find((t) => BigInt(t.netMinor) !== 0n);
  return (
    <View style={{ gap: 12 }}>
      <Text variant="micro" color="textMuted">Total balance</Text>
      {main ? (
        <View>
          <Text color="textMuted">{BigInt(main.netMinor) > 0n ? "you are owed" : "you owe"}</Text>
          <Amount testID="home-balance" minor={main.netMinor} currencyCode={main.currencyCode} variant="display" />
        </View>
      ) : (
        <Text variant="display" color="settled" testID="home-balance">settled up</Text>
      )}
      {totals.map((t) => (
        <View key={t.currencyCode} style={{ flexDirection: "row", gap: 12 }} testID={`home-total-${t.currencyCode}`}>
          {([["you owe", t.iOweMinor, c.oweBg, "owe"], ["you are owed", t.owedToMeMinor, c.owedBg, "owed"]] as const).map(([label, v, bg, tone]) => (
            <View key={label} style={{ flex: 1, backgroundColor: bg, borderRadius: 16, padding: 14 }}>
              <Text variant="caption" color="textMuted">{label}</Text>
              <Text variant="title3" color={tone}>{amountText(v, t.currencyCode)}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function BalanceTrail({ balances }: { balances: Money[] }) {
  const nz = nonZero(balances);
  if (!nz.length) return <Text variant="caption" color="settled">settled up</Text>;
  return (
    <View style={{ alignItems: "flex-end" }}>
      {nz.map((m) => (
        <Text key={m.currencyCode} variant="caption" color={BigInt(m.amountMinor) > 0n ? "owed" : "owe"}>{balanceWords(m)}</Text>
      ))}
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

  const row = (r: Row) => (
    <ListRow key={r.id} testID={r.testID} title={r.name} leading={<Avatar id={r.id} name={r.name} square={r.square} />}
      trailing={<BalanceTrail balances={r.balances} />} onPress={() => router.push(r.href as never)} />
  );

  return (
    <Screen testID="home-screen">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {me.data ? <Avatar id={me.data.id} name={me.data.name} size={36} /> : null}
        <Text variant="caption" color="textMuted" style={{ flex: 1 }}>Hi, {me.data?.name.split(" ")[0] ?? "there"}</Text>
        <IconButton testID="home-friends" label="Friends" onPress={() => router.push("/friends")}><UserPlus color={c.text} size={20} /></IconButton>
      </View>
      {q.isPending ? <Loading /> : q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : (
        <>
          <Hero totals={q.data.totals} />
          <Segmented testID="home-seg" value={tab} onChange={setTab} options={[{ value: "friends", label: "Friends" }, { value: "groups", label: "Groups" }]} />
          <Card>
            {open.map(row)}
            {!open.length ? <Text color="textMuted" style={{ padding: 16 }}>You're all settled up.</Text> : null}
            {settled.length ? (
              <ListRow testID="home-settled-toggle" title={`Settled up (${settled.length})`} meta={showSettled ? "Hide" : "Show"} onPress={() => setShowSettled(!showSettled)} />
            ) : null}
            {showSettled ? settled.map(row) : null}
          </Card>
        </>
      )}
    </Screen>
  );
}

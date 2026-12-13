import { useGroups } from "@repo/api-client/react";
import { router } from "expo-router";
import Plus from "lucide-react-native/icons/plus";
import { useState } from "react";
import { View } from "react-native";
import { balanceWords, errorMessage, nonZero } from "@/features/format";
import { Avatar, AvatarStack, Card, Chip, Empty, ErrorState, IconButton, ListRow, Loading, Screen, Text, useColors } from "@/ui";

type Filter = "all" | "outstanding" | "settled";

export function GroupsScreen() {
  const q = useGroups();
  const c = useColors();
  const [filter, setFilter] = useState<Filter>("all");
  const groups = (q.data ?? []).filter((g) => {
    const open = nonZero(g.myBalances).length > 0;
    return filter === "all" || (filter === "outstanding" ? open : !open);
  });
  return (
    <Screen testID="groups-screen" refresh={{ refreshing: q.isRefetching, onRefresh: () => void q.refetch() }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text variant="title1" style={{ flex: 1 }}>Groups</Text>
        <IconButton testID="groups-new" label="New group" onPress={() => router.push("/groups/new")}><Plus color={c.text} size={20} /></IconButton>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["all", "outstanding", "settled"] as const).map((f) => (
          <Chip key={f} testID={`groups-filter-${f}`} label={f[0]!.toUpperCase() + f.slice(1)} selected={filter === f} onPress={() => setFilter(f)} />
        ))}
      </View>
      {q.isPending ? <Loading /> : q.error ? <ErrorState message={errorMessage(q.error)!} onRetry={q.refetch} /> : (
        <Card>
          {groups.map((g) => {
            const nz = nonZero(g.myBalances);
            return (
              <ListRow key={g.id} testID={`group-row-${g.name}`} title={g.name}
                meta={`${g.members.length} members${nz.length ? "" : " · settled up"}`}
                below={<View style={{ marginTop: 4 }}><AvatarStack users={g.members} /></View>}
                leading={<Avatar id={g.id} name={g.name} size={48} square />}
                onPress={() => router.push(`/groups/${g.id}`)}
                trailing={<View style={{ alignItems: "flex-end" }}>{nz.map((m) => (
                  <Text key={m.currencyCode} variant="caption" color={BigInt(m.amountMinor) > 0n ? "owed" : "owe"}>{balanceWords(m)}</Text>
                ))}</View>}
              />
            );
          })}
          {!groups.length ? (q.data?.length ? <Empty testID="groups-empty" text="No groups match this filter." /> : (
            <Empty testID="groups-empty" title="No groups yet" text="Start a group to split trips, homes and dinners."
              action={{ testID: "groups-empty-new", label: "Create a group", onPress: () => router.push("/groups/new") }}
              secondary={{ testID: "groups-empty-import", label: "Import from Splitwise", onPress: () => router.push("/import") }} />
          )) : null}
        </Card>
      )}
    </Screen>
  );
}

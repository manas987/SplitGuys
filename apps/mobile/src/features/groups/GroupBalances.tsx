import type { GroupDetail } from "@repo/api-client";
import { useUpdateGroup } from "@repo/api-client/react";
import { Switch, View } from "react-native";
import { debtText, nonZero } from "@/features/format";
import { Avatar, Card, ListRow, Text } from "@/ui";
import { amountText } from "@/ui/amountFormat";

export function GroupBalances({ group, me }: { group: GroupDetail; me: string }) {
  const update = useUpdateGroup();
  const nameOf = (id: string) => group.members.find((m) => m.id === id)?.name ?? "Someone";
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text style={{ flex: 1 }}>Simplify debts</Text>
        <Switch testID="group-simplify" value={group.simplifyDebts} disabled={update.isPending}
          onValueChange={(simplifyDebts) => update.mutate({ groupId: group.id, input: { simplifyDebts } })} />
      </View>
      <Text variant="micro" color="textMuted">Suggested payments</Text>
      <Card>
        {group.simplifiedDebts.map((d, i) => (
          <Text key={i} testID={`group-debt-${i}`} style={{ padding: 14 }} color={d.fromUserId === me ? "owe" : d.toUserId === me ? "owed" : "text"}>
            {debtText(d, me, nameOf)}
          </Text>
        ))}
        {!group.simplifiedDebts.length ? <Text color="textMuted" style={{ padding: 14 }}>Everyone is settled up.</Text> : null}
      </Card>
      <Text variant="micro" color="textMuted">Members</Text>
      <Card>
        {group.memberBalances.map((mb) => {
          const nz = nonZero(mb.balances);
          return (
            <ListRow key={mb.userId} testID={`group-member-balance-${nameOf(mb.userId)}`} title={mb.userId === me ? "You" : nameOf(mb.userId)}
              leading={<Avatar id={mb.userId} name={nameOf(mb.userId)} size={32} />}
              meta={nz.length ? nz.map((m) => `${BigInt(m.amountMinor) > 0n ? "gets back" : "owes"} ${amountText(m.amountMinor, m.currencyCode)}`).join(" · ") : "settled up"} />
          );
        })}
      </Card>
    </View>
  );
}

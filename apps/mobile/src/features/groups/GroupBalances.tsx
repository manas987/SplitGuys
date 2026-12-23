import { nonZero } from "@repo/core";
import type { GroupDetail } from "@repo/api-client";
import { useUpdateGroup } from "@repo/api-client/react";
import { router } from "expo-router";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { Switch, View } from "react-native";
import { debtText, errorMessage } from "@/features/format";
import { Avatar, Card, ListRow, Text, useColors } from "@/ui";
import { amountText } from "@/ui/amountFormat";

export function GroupBalances({ group, me }: { group: GroupDetail; me: string }) {
  const c = useColors();
  const update = useUpdateGroup();
  const nameOf = (id: string) => group.members.find((m) => m.id === id)?.name ?? "Someone";
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text>Simplify debts</Text>
          <Text variant="caption" color="textMuted">Combine debts to minimize the number of payments.</Text>
        </View>
        <Switch testID="group-simplify" accessibilityLabel="Simplify debts" value={group.simplifyDebts} disabled={update.isPending || !!group.deletedAt}
          trackColor={{ true: c.sel, false: c.textFaint }} thumbColor={group.simplifyDebts ? c.onSel : c.onInk}
          onValueChange={(simplifyDebts) => update.mutate({ groupId: group.id, input: { simplifyDebts } })} />
      </View>
      {update.error ? <Text testID="group-simplify-error" variant="caption" color="danger">{errorMessage(update.error)}</Text> : null}
      <Text variant="micro" color="textMuted">Suggested payments</Text>
      <Card>
        {group.simplifiedDebts.map((d, i) => {
          const mine = d.fromUserId === me || d.toUserId === me;
          return (
            <ListRow key={i} testID={`group-debt-${i}`} title={debtText(d, me, nameOf)}
              leading={
                <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                  <Avatar id={d.fromUserId} name={nameOf(d.fromUserId)} size={28} />
                  <ArrowRight color={c.textMuted} size={14} />
                  <Avatar id={d.toUserId} name={nameOf(d.toUserId)} size={28} />
                </View>
              }
              meta={mine ? "Tap to record this payment" : undefined}
              trailing={mine ? <ChevronRight color={c.textMuted} size={18} /> : null}
              onPress={mine ? () => router.push({ pathname: "/settle", params: { groupId: group.id, from: d.fromUserId, to: d.toUserId, currency: d.currencyCode } }) : undefined} />
          );
        })}
        {!group.simplifiedDebts.length ? <Text color="textMuted" style={{ padding: 14 }}>Everyone is settled up.</Text> : null}
      </Card>
      <Text variant="micro" color="textMuted">Member balances</Text>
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

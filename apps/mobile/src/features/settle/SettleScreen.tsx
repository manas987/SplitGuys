import type { Debt } from "@repo/api-client";
import { queries, useApi, useCreatePayment, useMe } from "@repo/api-client/react";
import { toDecimalString } from "@repo/core";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { debtText, errorMessage, isoDate } from "@/features/format";
import { Button, Card, Empty, Header, Input, ListRow, Loading, Screen, Text } from "@/ui";
import { friendDebts, myDebts, paymentBody } from "./settle";

export function SettleScreen() {
  const { groupId, friendId } = useLocalSearchParams<{ groupId?: string; friendId?: string }>();
  const api = useApi();
  const me = useMe().data?.id ?? "";
  const group = useQuery({ ...queries.group(api, groupId ?? ""), enabled: !!groupId });
  const friend = useQuery({ ...queries.friend(api, friendId ?? ""), enabled: !!friendId });
  const pay = useCreatePayment();
  const [picked, setPicked] = useState<Debt | null>(null);
  const [amount, setAmount] = useState("");

  const debts = group.data ? myDebts(group.data.simplifiedDebts, me) : friend.data ? friendDebts(friend.data.user.id, me, friend.data.balances) : [];
  const users = group.data?.members ?? (friend.data ? [friend.data.user] : []);
  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? "Someone";
  const loading = (!!groupId && group.isPending) || (!!friendId && friend.isPending) || !me;
  const choose = (d: Debt) => { setPicked(d); setAmount(toDecimalString(BigInt(d.amountMinor), d.currencyCode)); };
  const built = picked ? paymentBody(picked, amount, groupId ?? null, isoDate()) : null;

  return (
    <Screen testID="settle-screen"
      footer={<Button testID="settle-save" label="Record payment" disabled={!built?.ok} loading={pay.isPending}
        onPress={() => built?.ok && pay.mutate(built.body, { onSuccess: () => router.back() })} />}>
      <Header close title="Settle up" testID="settle-close" />
      {loading ? <Loading /> : (
        <>
          <Text variant="micro" color="textMuted">Choose a balance to settle</Text>
          <Card>
            {debts.map((d, i) => (
              <ListRow key={i} testID={`settle-debt-${i}`} title={debtText(d, me, nameOf)} meta={picked === d ? "Selected" : undefined} onPress={() => choose(d)} />
            ))}
            {!debts.length ? <Empty testID="settle-empty" text="Nothing to settle — you're all square." /> : null}
          </Card>
          {picked ? (
            <>
              <Text>{picked.fromUserId === me ? "You pay" : `${nameOf(picked.fromUserId)} pays`} {picked.toUserId === me ? "you" : nameOf(picked.toUserId)}</Text>
              <Input testID="settle-amount" label={`Amount (${picked.currencyCode})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
              {built && !built.ok ? <Text color="owe">{built.error}</Text> : null}
            </>
          ) : null}
          {pay.error ? <Text testID="settle-error" color="danger">{errorMessage(pay.error)}</Text> : null}
        </>
      )}
    </Screen>
  );
}

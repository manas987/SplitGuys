import { held, queries, useApi, useCreatePayment, useMe, usePendingWrites } from "@repo/api-client/react";
import { countPending, debtKey, friendSettleDebts, groupSettleDebts, type GroupDebt, mineFirst, minusPending, selectDebt, todayIso, sanitizeAmountInput, shortDate, toDecimalString } from "@repo/core";
import { onlineManager, useQuery } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useLocalSearchParams } from "expo-router";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import Calendar from "lucide-react-native/icons/calendar";
import Check from "lucide-react-native/icons/check";
import { useEffect, useRef, useState } from "react";
import { TextInput, View } from "react-native";
import { DateSheet } from "@/features/expenses/DateSheet";
import { debtText, errorMessage } from "@/features/format";
import { goBack, haptic, Avatar, Button, Card, Chip, Empty, ErrorState, Header, ListRow, Loading, Screen, Text, radius, toast, type, useColors } from "@/ui";
import { amountText } from "@/ui/amountFormat";
import { paymentBody, pickDebt } from "./settle";

export function SettleScreen() {
  const { groupId, friendId, from, to, currency } = useLocalSearchParams<{ groupId?: string; friendId?: string; from?: string; to?: string; currency?: string }>();
  const c = useColors();
  const api = useApi();
  const meQ = useMe().data;
  const me = meQ?.id ?? "";
  // held: offline with nothing cached is an error, not an endless spinner; a failed load isn't "all settled up" (hunt #24).
  const group = held(useQuery({ ...queries.group(api, groupId ?? ""), enabled: !!groupId }));
  const friend = held(useQuery({ ...queries.friend(api, friendId ?? ""), enabled: !!friendId }));
  const failed = (groupId && !group.data && group.error) || (friendId && !friend.data && friend.error) || null;
  const pay = useCreatePayment();
  const [chosen, setChosen] = useState<string | null>(null); // which debt, not a copy of it: amounts stay live
  const [typed, setTyped] = useState<string | null>(null);
  const [date, setDate] = useState(todayIso());
  const [dateOpen, setDateOpen] = useState(false);
  const [draftId] = useState(randomUUID); // a double tap re-sends the same payment; the server records it once
  const sent = useRef(false);

  // Payments still waiting to sync come off their debt: recording the same debt twice offline was possible (hunt #6).
  // Not ones the server already has: `recorded` comes in the same response as the debts, which include them (B-116).
  const queued = usePendingWrites().filter((w) => w.kind === "payment");
  const owed = group.data ? groupSettleDebts(group.data, me) : friend.data ? mineFirst(friendSettleDebts(friend.data.user.id, me, friend.data.groups), me) : [];
  const recorded = (group.data ?? friend.data)?.recordedPaymentIds;
  const debts = minusPending(owed, queued, recorded);
  const sending = countPending(owed, queued, recorded); // only the ones taken off here
  const groupName = (id: string | null) => friend.data?.groups.find((g) => g.groupId === id)?.groupName ?? "Non-group";
  const users = group.data?.members ?? (friend.data ? [friend.data.user] : []);
  const nameOf = (id: string) => (id === me ? "You" : users.find((u) => u.id === id)?.name ?? "Someone");
  const realName = (id: string) => (id === me ? meQ?.name : users.find((u) => u.id === id)?.name) ?? nameOf(id); // avatars keep real initials
  const loading = (!!groupId && group.isPending) || (!!friendId && friend.isPending) || !me;
  const choose = (d: GroupDebt) => { setChosen(debtKey(d)); setTyped(null); };
  const pre = pickDebt(debts, { from, to, currency });
  useEffect(() => { if (pre && !chosen) choose(pre); }, [pre]); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = selectDebt(debts, chosen);
  const picked = chosen && !loading ? sel.debt : null;
  const gone = !!chosen && !loading && sel.gone;
  const amount = typed ?? (picked ? toDecimalString(BigInt(picked.amountMinor), picked.currencyCode) : "");
  const built = picked ? paymentBody(picked, amount, date) : null;

  return (
    <Screen testID="settle-screen"
      footer={<Button testID="settle-save" label="Record payment" disabled={!built?.ok} loading={pay.isPending}
        onPress={() => { if (!built?.ok || sent.current) return; sent.current = true; haptic.success(); pay.fire({ ...built.body, id: draftId }); toast(onlineManager.isOnline() ? "Payment recorded" : "Payment saved offline. It syncs when you're back online."); goBack(); }} />}>
      <Header close title="Settle up" testID="settle-close" />
      {failed ? <ErrorState message={errorMessage(failed)!} onRetry={() => void (groupId ? group.refetch() : friend.refetch())} /> : loading ? <Loading /> : (
        <>
          <Text variant="micro" color="textMuted">Choose a balance to settle</Text>
          <Card>
            {debts.map((d, i) => {
              const on = debtKey(d) === chosen;
              return (
                <ListRow key={i} testID={`settle-debt-${i}`} title={debtText(d, me, nameOf)} titleLines={2} selected={on} onPress={() => choose(d)}
                  leading={
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                      <Avatar id={d.fromUserId} name={realName(d.fromUserId)} size={28} /><ArrowRight color={c.textMuted} size={14} /><Avatar id={d.toUserId} name={realName(d.toUserId)} size={28} />
                    </View>
                  }
                  meta={`${d.fromUserId === me ? "you pay" : "you receive"}${friendId ? ` · ${groupName(d.groupId)}` : ""}`}
                  trailing={
                    <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? c.sel : c.borderStrong, backgroundColor: on ? c.sel : "transparent", alignItems: "center", justifyContent: "center" }}>
                      {on ? <Check color={c.onSel} size={14} /> : null}
                    </View>
                  } />
              );
            })}
            {!debts.length ? <Empty testID="settle-empty" text="Nothing to settle. You're all settled up." /> : null}
          </Card>
          {sending ? <Text testID="settle-syncing" color="textMuted">Counting {sending} payment{sending > 1 ? "s" : ""} still waiting to sync.</Text> : null}
          {gone ? <Text testID="settle-gone" color="textMuted">That balance is already settled.</Text> : null}
          {picked ? (
            <Card style={{ padding: 16, gap: 12, borderRadius: radius.xl }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Avatar id={picked.fromUserId} name={realName(picked.fromUserId)} size={32} />
                <Text variant="bodyStrong">{nameOf(picked.fromUserId)}</Text>
                <ArrowRight color={c.textMuted} size={16} />
                <Avatar id={picked.toUserId} name={realName(picked.toUserId)} size={32} />
                <Text variant="bodyStrong">{nameOf(picked.toUserId)}</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Chip testID="settle-currency" label={picked.currencyCode} />
                <TextInput testID="settle-amount" accessibilityLabel={`Amount (${picked.currencyCode})`} value={amount} onChangeText={(v) => setTyped((prev) => sanitizeAmountInput(v, prev ?? amount, picked.currencyCode))} keyboardType="decimal-pad"
                  placeholder="0.00" placeholderTextColor={c.textFaint} style={[type.display, { flex: 1, color: c.text }]} />
              </View>
              <Text variant="caption" color="textMuted">Outstanding: {amountText(picked.amountMinor, picked.currencyCode)}</Text>
              {built?.ok && built.rest > 0n ? <Text testID="settle-rest" variant="caption" color="textMuted">{amountText(built.rest, picked.currencyCode)} still owed after this</Text> : null}
              <View style={{ flexDirection: "row" }}>
                <Chip testID="settle-date" icon={<Calendar color={c.text} size={14} />} label={date === todayIso() ? "Today" : shortDate(date)} onPress={() => setDateOpen(true)} />
              </View>
              {built && !built.ok ? <Text color="danger">{built.error}</Text> : null}
            </Card>
          ) : null}
          {pay.error ? <Text testID="settle-error" color="danger">{errorMessage(pay.error)}</Text> : null}
        </>
      )}
      <DateSheet visible={dateOpen} onClose={() => setDateOpen(false)} value={date} onChange={setDate} />
    </Screen>
  );
}

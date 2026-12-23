import { CURRENCIES, freshIdOnChange } from "@repo/core";
import { randomUUID } from "expo-crypto";
import { useCreateGroup, useFriends, useMe } from "@repo/api-client/react";
import { router, useLocalSearchParams } from "expo-router";
import Check from "lucide-react-native/icons/check";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useState } from "react";
import { View } from "react-native";
import { CurrencySheet } from "@/features/expenses/PickerSheets";
import { errorMessage } from "@/features/format";
import { Avatar, Button, Card, Chip, Header, Input, ListRow, Screen, Text, toast, useColors } from "@/ui";

export const GROUP_TYPES = ["home", "trip", "couple", "other"] as const;

export function NewGroupScreen() {
  const back = useLocalSearchParams<{ back?: string }>().back === "1";
  const c = useColors();
  const me = useMe().data;
  const friends = useFriends();
  const create = useCreateGroup();
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof GROUP_TYPES)[number]>("trip");
  // null = not picked yet: show (and the server applies) my default currency.
  const [currency, setCurrency] = useState<string | null>(null);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const code = currency ?? me?.defaultCurrency;
  const cur = CURRENCIES.find((x) => x.code === code);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const toggle = (id: string) => setMemberIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const [idFor] = useState(() => freshIdOnChange(randomUUID));
  const save = () => {
    if (create.isPending) return;
    const body = { name: name.trim(), type, memberIds, ...(currency ? { defaultCurrency: currency } : {}) };
    // Same id for a retry after a lost response: the server returns the same group (hunt #34).
    create.mutate({ ...body, id: idFor(body) }, { onSuccess: (g) => { toast(`${g.name} created`); if (back) router.back(); else router.replace(`/groups/${g.id}`); } }); // ?back=1: from the expense form
  };

  return (
    <Screen testID="group-new-screen"
      // The error sits by the button: at the end of a long friends list it was off screen (hunt #99).
      footer={<View style={{ gap: 8 }}>
          {create.error ? <Text testID="group-new-error" color="danger">{errorMessage(create.error)}</Text> : null}
          <Button testID="group-create" label="Create group" onPress={save} disabled={!name.trim()} loading={create.isPending} />
      </View>}>
      <Header title="New group" />
      <Input testID="group-name" label="Group name" value={name} onChangeText={setName} maxLength={100} placeholder="e.g. Goa trip" autoFocus />
      <Text variant="caption" color="textMuted">Type</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {GROUP_TYPES.map((t) => <Chip key={t} testID={`group-type-${t}`} label={t[0]!.toUpperCase() + t.slice(1)} selected={type === t} onPress={() => setType(t)} />)}
      </View>
      <Card>
        <ListRow testID="group-currency" title="Default currency" meta={cur ? `${cur.symbol.trim()} ${cur.code}` : code}
          trailing={<ChevronRight color={c.textMuted} size={18} />} onPress={() => setCurrencyOpen(true)} />
      </Card>
      <Text variant="caption" color="textMuted">Members (you can add more by email later)</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {me ? <Chip testID="group-member-you" label="You" selected icon={<Avatar id={me.id} name={me.name} size={20} />} /> : null}
        {(friends.data ?? []).map((f) => {
          const on = memberIds.includes(f.user.id);
          return (
            <Chip key={f.user.id} testID={`group-member-${f.user.name}`} label={f.user.name} selected={on} onPress={() => toggle(f.user.id)}
              icon={on ? <Check color={c.onInk} size={16} /> : <Avatar id={f.user.id} name={f.user.name} size={20} />} />
          );
        })}
        {friends.data && !friends.data.length ? <Text color="textMuted">No friends yet.</Text> : null}
      </View>
      <CurrencySheet visible={currencyOpen} onClose={() => setCurrencyOpen(false)} value={code ?? ""} onChange={setCurrency} />
    </Screen>
  );
}

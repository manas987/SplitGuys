import { useFriends, useGroups } from "@repo/api-client/react";
import { CATEGORIES, CURRENCIES } from "@repo/core";
import { router } from "expo-router";
import Check from "lucide-react-native/icons/check";
import Search from "lucide-react-native/icons/search";
import { useState } from "react";
import { View } from "react-native";
import { Button, Chip, Input, ListRow, Sheet, Text, useColors } from "@/ui";
import type { With } from "./usePeople";

export { DateSheet } from "./DateSheet";

type Base = { visible: boolean; onClose: () => void };
const wrap = { flexDirection: "row", flexWrap: "wrap", gap: 8 } as const;
const NAMES: Record<string, string> = {
  USD: "US dollar", EUR: "Euro", GBP: "British pound", INR: "Indian rupee", JPY: "Japanese yen", CAD: "Canadian dollar", AUD: "Australian dollar",
  CHF: "Swiss franc", CNY: "Chinese yuan", SGD: "Singapore dollar", AED: "UAE dirham", HKD: "Hong Kong dollar", NZD: "New Zealand dollar",
  SEK: "Swedish krona", NOK: "Norwegian krone", DKK: "Danish krone", MXN: "Mexican peso", BRL: "Brazilian real", ZAR: "South African rand",
  KRW: "South Korean won", THB: "Thai baht", IDR: "Indonesian rupiah", MYR: "Malaysian ringgit", PHP: "Philippine peso", PLN: "Polish złoty",
};

export function CurrencySheet({ value, onChange, ...b }: Base & { value: string; onChange: (c: string) => void }) {
  const c = useColors();
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  // Current choice pinned first, then the rest; filtered by code or name.
  const list = [...CURRENCIES].sort((a, z) => Number(z.code === value) - Number(a.code === value))
    .filter((x) => !needle || x.code.toLowerCase().includes(needle) || (NAMES[x.code] ?? "").toLowerCase().includes(needle));
  return (
    <Sheet testID="currency-sheet" title="Currency" done={false} {...b}>
      <Input testID="currency-search" label="Search currencies" hideLabel placeholder="Search code or name" value={q} onChangeText={setQ}
        autoCapitalize="none" style={{ borderRadius: 999 }} leading={<Search color={c.textMuted} size={18} />} />
      <View>
        {list.map((x) => (
          <ListRow key={x.code} testID={`currency-${x.code}`} title={`${x.code} · ${x.symbol.trim()}`} meta={NAMES[x.code]} selected={value === x.code}
            trailing={value === x.code ? <Check color={c.text} size={18} /> : null} onPress={() => { onChange(x.code); setQ(""); b.onClose(); }} />
        ))}
      </View>
    </Sheet>
  );
}

export function CategorySheet({ value, onChange, ...b }: Base & { value: string; onChange: (c: string) => void }) {
  const groups = [...new Set(CATEGORIES.map((c) => c.group))];
  return (
    <Sheet testID="category-sheet" title="Category" done={false} {...b}>
      {groups.map((g) => (
        <View key={g} style={{ gap: 8 }}>
          <Text variant="micro" color="textMuted">{g}</Text>
          <View style={wrap}>
            {CATEGORIES.filter((c) => c.group === g).map((c) => (
              <Chip key={c.id} testID={`category-${c.id}`} label={c.label} selected={value === c.id} onPress={() => { onChange(c.id); b.onClose(); }} />
            ))}
          </View>
        </View>
      ))}
    </Sheet>
  );
}

export function WithSheet({ value, onChange, ...b }: Base & { value: With; onChange: (w: With) => void }) {
  const groups = useGroups().data ?? [];
  const friends = useFriends().data ?? [];
  const toggleFriend = (id: string) =>
    onChange({ groupId: null, friendIds: value.friendIds.includes(id) ? value.friendIds.filter((x) => x !== id) : [...value.friendIds, id] });
  const go = (href: "/friends/add" | "/groups/new") => { b.onClose(); router.push(href); };
  return (
    <Sheet testID="with-sheet" title="With you and…" {...b}>
      {groups.length ? <Text variant="micro" color="textMuted">Group</Text> : null}
      {groups.length ? (
        <View style={wrap}>
          {groups.map((g) => (
            <Chip key={g.id} testID={`with-group-${g.name}`} label={g.name} selected={value.groupId === g.id}
              onPress={() => onChange(value.groupId === g.id ? { groupId: null, friendIds: [] } : { groupId: g.id, friendIds: [] })} />
          ))}
        </View>
      ) : null}
      {friends.length ? <Text variant="micro" color="textMuted">Friends (no group)</Text> : null}
      {friends.length ? (
        <View style={wrap}>
          {friends.map((f) => (
            <Chip key={f.user.id} testID={`with-friend-${f.user.name}`} label={f.user.name} selected={value.friendIds.includes(f.user.id)} onPress={() => toggleFriend(f.user.id)} />
          ))}
        </View>
      ) : null}
      {!groups.length && !friends.length ? <Text color="textMuted" style={{ textAlign: "center" }}>Add a friend or create a group to split with someone.</Text> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Button testID="with-add-friend" label="Add a friend" variant="secondary" size="sm" onPress={() => go("/friends/add")} /></View>
        <View style={{ flex: 1 }}><Button testID="with-new-group" label="Create group" variant="secondary" size="sm" onPress={() => go("/groups/new")} /></View>
      </View>
    </Sheet>
  );
}

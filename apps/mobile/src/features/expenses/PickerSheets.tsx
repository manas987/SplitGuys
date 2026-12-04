import { useFriends, useGroups } from "@repo/api-client/react";
import { CATEGORIES, CURRENCIES } from "@repo/core";
import { useState } from "react";
import { View } from "react-native";
import { isoDate } from "@/features/format";
import { Chip, Input, Sheet, Text } from "@/ui";
import type { With } from "./usePeople";

type Base = { visible: boolean; onClose: () => void };
const wrap = { flexDirection: "row", flexWrap: "wrap", gap: 8 } as const;

export function CurrencySheet({ value, onChange, ...b }: Base & { value: string; onChange: (c: string) => void }) {
  return (
    <Sheet testID="currency-sheet" title="Currency" {...b}>
      <View style={wrap}>
        {CURRENCIES.map((c) => (
          <Chip key={c.code} testID={`currency-${c.code}`} label={`${c.symbol} ${c.code}`} selected={value === c.code} onPress={() => { onChange(c.code); b.onClose(); }} />
        ))}
      </View>
    </Sheet>
  );
}

export function CategorySheet({ value, onChange, ...b }: Base & { value: string; onChange: (c: string) => void }) {
  const groups = [...new Set(CATEGORIES.map((c) => c.group))];
  return (
    <Sheet testID="category-sheet" title="Category" {...b}>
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

export function DateSheet({ value, onChange, ...b }: Base & { value: string; onChange: (d: string) => void }) {
  const [text, setText] = useState(value);
  const yesterday = isoDate(new Date(Date.now() - 86_400_000));
  // ponytail: typed YYYY-MM-DD instead of a calendar; add @react-native-community/datetimepicker if wanted.
  const commit = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && onChange(v);
  return (
    <Sheet testID="date-sheet" title="Date" {...b}>
      <View style={wrap}>
        <Chip testID="date-today" label="Today" selected={value === isoDate()} onPress={() => { onChange(isoDate()); setText(isoDate()); }} />
        <Chip testID="date-yesterday" label="Yesterday" selected={value === yesterday} onPress={() => { onChange(yesterday); setText(yesterday); }} />
      </View>
      <Input testID="date-input" label="Date (YYYY-MM-DD)" value={text} onChangeText={(v) => { setText(v); commit(v); }} keyboardType="numbers-and-punctuation" />
    </Sheet>
  );
}

export function WithSheet({ value, onChange, ...b }: Base & { value: With; onChange: (w: With) => void }) {
  const groups = useGroups();
  const friends = useFriends();
  const toggleFriend = (id: string) =>
    onChange({ groupId: null, friendIds: value.friendIds.includes(id) ? value.friendIds.filter((x) => x !== id) : [...value.friendIds, id] });
  return (
    <Sheet testID="with-sheet" title="With you and…" {...b}>
      <Text variant="micro" color="textMuted">Group</Text>
      <View style={wrap}>
        {(groups.data ?? []).map((g) => (
          <Chip key={g.id} testID={`with-group-${g.name}`} label={g.name} selected={value.groupId === g.id}
            onPress={() => onChange(value.groupId === g.id ? { groupId: null, friendIds: [] } : { groupId: g.id, friendIds: [] })} />
        ))}
      </View>
      <Text variant="micro" color="textMuted">Friends (no group)</Text>
      <View style={wrap}>
        {(friends.data ?? []).map((f) => (
          <Chip key={f.user.id} testID={`with-friend-${f.user.name}`} label={f.user.name} selected={value.friendIds.includes(f.user.id)} onPress={() => toggleFriend(f.user.id)} />
        ))}
      </View>
    </Sheet>
  );
}

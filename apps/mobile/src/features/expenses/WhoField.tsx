// "With you and: [chips] type…" (Splitwise-style). While the field is focused, matching groups and friends drop
// down under it; tap one to add it. A group replaces everything; friends add up. Backspace on empty removes the last chip.
import { useFriends, useGroups } from "@repo/api-client/react";
import { router } from "expo-router";
import Check from "lucide-react-native/icons/check";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { Avatar, Button, Card, ListRow, Text, haptic, radius, type, useColors } from "@/ui";

const MAX = 3; // per section until you search; keeps the form in view
import type { With } from "./usePeople";

type Props = {
  value: With; chips: { id: string; label: string; group?: boolean }[]; autoFocus: boolean;
  onGroup: (id: string) => void; onFriend: (id: string) => void; onRemove: (id: string) => void;
};

export function WhoField({ value, chips, autoFocus, onGroup, onFriend, onRemove }: Props) {
  const c = useColors();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(autoFocus);
  const needle = q.trim().toLowerCase();
  const has = (...s: string[]) => !needle || s.some((x) => x.toLowerCase().includes(needle));
  const allGroups = (useGroups().data ?? []).filter((g) => has(g.name));
  const allFriends = (useFriends().data ?? []).filter((f) => has(f.user.name));
  const cap = needle ? 8 : MAX;
  const [groups, friends] = [allGroups.slice(0, cap), allFriends.slice(0, cap)];
  const more = allGroups.length + allFriends.length - groups.length - friends.length;
  const pick = (fn: () => void) => () => { haptic.select(); setQ(""); fn(); };
  const empty = !chips.length;

  return (
    <View style={{ gap: 8 }}>
      <View testID="who-field" style={{
        flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, minHeight: 48, paddingHorizontal: 12, paddingVertical: 6,
        borderRadius: radius.md, borderWidth: 2, borderColor: open ? c.accent : "transparent", backgroundColor: open ? c.surface : c.bgSubtle,
      }}>
        <Text color="textMuted">With you and:</Text>
        {chips.map((p) => (
          <Pressable key={p.id} testID={`who-chip-${p.label}`} accessibilityRole="button" accessibilityLabel={`Remove ${p.label}`} onPress={() => onRemove(p.id)} hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }} // 28px chip → 44px target
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 3, paddingRight: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: c.ink }}>
            <Avatar id={p.id} name={p.label} size={22} square={p.group} />
            <Text variant="caption" style={{ color: c.onInk, fontWeight: "600" }}>{p.label}</Text>
            <X color={c.onInk} size={14} />
          </Pressable>
        ))}
        <TextInput testID="who-search" accessibilityLabel="Add people or a group" value={q} onChangeText={setQ} autoFocus={autoFocus} autoCapitalize="none"
          placeholder={empty ? "Enter a name or group" : ""} placeholderTextColor={c.textFaint} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
          onKeyPress={(e) => { if (e.nativeEvent.key === "Backspace" && !q && chips.length) onRemove(chips[chips.length - 1]!.id); }}
          style={[type.body, { flexGrow: 1, minWidth: 80, paddingVertical: 4, color: c.text }]} />
      </View>

      {open ? (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(120)}>
        <Card testID="who-suggestions" style={{ paddingVertical: 4 }}>
          {groups.length ? <Text variant="micro" color="textMuted" style={{ paddingHorizontal: 16, paddingTop: 10 }}>Groups</Text> : null}
          {groups.map((g) => (
            <ListRow key={g.id} testID={`who-group-${g.name}`} title={g.name} meta={`Group · ${g.members.length} people`} selected={value.groupId === g.id}
              leading={<Avatar id={g.id} name={g.name} size={36} square />} onPress={pick(() => onGroup(g.id))} />
          ))}
          {friends.length ? <Text variant="micro" color="textMuted" style={{ paddingHorizontal: 16, paddingTop: 10 }}>Friends</Text> : null}
          {friends.map((f) => {
            const on = value.friendIds.includes(f.user.id);
            return (
              <ListRow key={f.user.id} testID={`who-friend-${f.user.name}`} title={f.user.name} selected={on}
                leading={<Avatar id={f.user.id} name={f.user.name} size={36} />} trailing={on ? <Check color={c.text} size={18} /> : null}
                onPress={pick(() => onFriend(f.user.id))} />
            );
          })}
          {more > 0 ? <Text variant="caption" color="textMuted" style={{ paddingHorizontal: 16, paddingVertical: 10 }}>Type a name to see {more} more</Text> : null}
          {!groups.length && !friends.length ? (
            <View style={{ padding: 16, gap: 12 }}>
              <Text color="textMuted" style={{ textAlign: "center" }}>{needle ? "No one matches that." : "Add a friend or create a group to split with someone."}</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}><Button testID="with-add-friend" label="Add a friend" variant="secondary" size="sm" onPress={() => router.push("/friends/add?back=1")} /></View>
                <View style={{ flex: 1 }}><Button testID="with-new-group" label="Create group" variant="secondary" size="sm" onPress={() => router.push("/groups/new?back=1")} /></View>
              </View>
            </View>
          ) : null}
        </Card>
        </Animated.View>
      ) : null}
    </View>
  );
}

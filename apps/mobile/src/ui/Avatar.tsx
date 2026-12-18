import { initials, tintIndex } from "@repo/core";
import { View } from "react-native";
import { Text } from "./Text";
import { pastels, radius, useColors } from "./theme";

const pastelFor = (id: string) => pastels[tintIndex(id, pastels.length)]!;

// Groups get a rounded square so they read differently from people.
// ring: a bg-colored border so overlapping avatars stay separate.
export function Avatar({ id, name, size = 40, square, ring }: { id: string; name: string; size?: number; square?: boolean; ring?: boolean }) {
  const c = useColors();
  return (
    <View
      accessibilityLabel={name}
      style={[{ width: size, height: size, borderRadius: square ? radius.md : radius.full, backgroundColor: pastelFor(id), alignItems: "center", justifyContent: "center" },
        ring && { borderWidth: 2, borderColor: c.bg }]}
    >
      <Text variant="bodyStrong" style={{ fontSize: size * 0.38, lineHeight: size * 0.5, color: "#141413" }}>
        {initials(name)}
      </Text>
    </View>
  );
}

export function AvatarStack({ users, size = 24, max = 5 }: { users: { id: string; name: string }[]; size?: number; max?: number }) {
  return (
    <View style={{ flexDirection: "row" }} accessibilityLabel={users.map((u) => u.name).join(", ")}>
      {users.slice(0, max).map((u, i) => (
        <View key={u.id} style={{ marginLeft: i ? -size / 4 : 0 }}><Avatar id={u.id} name={u.name} size={size} ring /></View>
      ))}
      {users.length > max ? <Text variant="caption" color="textMuted" style={{ marginLeft: 6, alignSelf: "center" }}>+{users.length - max}</Text> : null}
    </View>
  );
}

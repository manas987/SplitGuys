import { View } from "react-native";
import { Text } from "./Text";
import { pastels, radius } from "./theme";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase() || "?";
}

function pastelFor(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return pastels[Math.abs(h) % pastels.length]!;
}

// Groups get a rounded square so they read differently from people.
export function Avatar({ id, name, size = 40, square }: { id: string; name: string; size?: number; square?: boolean }) {
  return (
    <View
      accessibilityLabel={name}
      style={{ width: size, height: size, borderRadius: square ? radius.md : radius.full, backgroundColor: pastelFor(id), alignItems: "center", justifyContent: "center" }}
    >
      <Text variant="bodyStrong" style={{ fontSize: size * 0.38, lineHeight: size * 0.5, color: "#141413" }}>
        {initials(name)}
      </Text>
    </View>
  );
}

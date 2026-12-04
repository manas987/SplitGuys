import type { ReactNode } from "react";
import { Pressable, StyleSheet } from "react-native";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

type Props = { label: string; onPress: () => void; testID: string; selected?: boolean; icon?: ReactNode };

// Pill chip (design-system chip bar). Selected = ink fill.
export function Chip({ label, onPress, testID, selected, icon }: Props) {
  const c = useColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? c.ink : c.surface, borderColor: selected ? c.ink : c.border }]}
    >
      {icon}
      <Text variant="caption" style={{ color: selected ? c.onInk : c.text, fontWeight: "600" }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: radius.full, borderWidth: 1 },
});

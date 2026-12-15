import type { ReactNode } from "react";
import { Pressable, StyleSheet } from "react-native";
import { haptic } from "./haptics";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

type Props = { label: string; onPress?: () => void; testID: string; selected?: boolean; icon?: ReactNode; error?: boolean };

// Pill chip. Selected = ink fill. No onPress = static pill (no button role).
// 36 visually, 44 to the finger via hitSlop.
export function Chip({ label, onPress, testID, selected, icon, error }: Props) {
  const c = useColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityState={onPress ? { selected: !!selected } : undefined}
      disabled={!onPress}
      onPress={onPress && (() => { haptic.select(); onPress(); })}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[styles.chip, {
        backgroundColor: selected ? c.ink : onPress ? c.surface : c.bgSubtle,
        borderColor: error ? c.danger : selected ? c.ink : onPress ? c.border : c.bgSubtle,
      }]}
    >
      {icon}
      <Text variant="caption" style={{ color: selected ? c.onInk : error ? c.danger : c.text, fontWeight: "600" }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: radius.full, borderWidth: 1 },
});

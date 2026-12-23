import type { ReactNode } from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { Press } from "./Press";
import { haptic } from "./haptics";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

type Props = { label: string; onPress?: () => void; testID: string; selected?: boolean; icon?: ReactNode; error?: boolean; style?: StyleProp<ViewStyle> };

// Pill chip. Selected = ink fill. No onPress = static pill (no button role).
// 36 visually, 44 to the finger via hitSlop.
export function Chip({ label, onPress, testID, selected, icon, error, style }: Props) {
  const c = useColors();
  return (
    <Press
      testID={testID}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityState={onPress ? { selected: !!selected } : undefined}
      disabled={!onPress}
      accessible={!!onPress} // a plain chip is text, not a "disabled" button to TalkBack (hunt #98)
      onPress={onPress && (() => { haptic.select(); onPress(); })}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[styles.chip, {
        backgroundColor: selected ? c.ink : onPress ? c.surface : c.bgSubtle,
        borderColor: error ? c.danger : selected ? c.sel : onPress ? c.border : c.bgSubtle,
      }, style]}
    >
      {icon}
      <Text variant="caption" style={{ flexShrink: 1, color: selected ? c.onInk : error ? c.danger : c.text, fontWeight: "600" }} numberOfLines={1}>{label}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: radius.full, borderWidth: 1 },
});

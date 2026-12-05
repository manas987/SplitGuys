import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

type Props = {
  label: string;
  onPress: () => void;
  testID: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "md" | "sm";
  disabled?: boolean;
  loading?: boolean;
};

export function Button({ label, onPress, testID, variant = "primary", size = "md", disabled, loading }: Props) {
  const c = useColors();
  // Disabled = flat subtle fill + faint text, not a translucent ink blob (audit #11).
  const bg = disabled && variant === "primary" ? c.bgSubtle : variant === "primary" ? c.ink : variant === "secondary" ? c.surface : "transparent";
  const fg = disabled ? c.textFaint : variant === "primary" ? c.onInk : variant === "danger" ? c.danger : c.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      hitSlop={size === "sm" ? 4 : undefined}
      style={({ pressed }) => [
        styles.base,
        size === "sm" && styles.sm,
        { backgroundColor: bg, transform: [{ scale: pressed ? 0.97 : 1 }] },
        variant === "secondary" && { borderWidth: 1, borderColor: c.borderStrong },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text variant="bodyStrong" style={{ color: fg }}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { height: 48, borderRadius: radius.full, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  sm: { height: 40, paddingHorizontal: 18 },
});

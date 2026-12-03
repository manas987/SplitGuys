import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

type Props = {
  label: string;
  onPress: () => void;
  testID: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
  loading?: boolean;
};

export function Button({ label, onPress, testID, variant = "primary", disabled, loading }: Props) {
  const c = useColors();
  const bg = variant === "primary" ? c.ink : variant === "secondary" ? c.surface : "transparent";
  const fg = variant === "primary" ? c.onInk : variant === "danger" ? c.danger : c.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: bg, opacity: disabled ? 0.4 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        variant === "secondary" && { borderWidth: 1, borderColor: c.borderStrong },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text variant="bodyStrong" style={{ color: fg }}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { height: 48, borderRadius: radius.full, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
});

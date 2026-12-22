import ArrowRight from "lucide-react-native/icons/arrow-right";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Press } from "./Press";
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
  /** Trailing arrow in an inset circle: for the one "go forward" action on a screen. */
  arrow?: boolean;
};

export function Button({ label, onPress, testID, variant = "primary", size = "md", disabled, loading, arrow }: Props) {
  const c = useColors();
  // Disabled = flat subtle fill + faint text, not a translucent ink blob.
  const bg = disabled && variant === "primary" ? c.bgSubtle : variant === "primary" ? c.ink : variant === "secondary" ? c.surface : "transparent";
  const fg = disabled ? c.textFaint : variant === "primary" ? c.onInk : variant === "danger" ? c.danger : c.text;
  const h = size === "sm" ? 40 : 52;
  return (
    <Press
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      hitSlop={size === "sm" ? 4 : undefined}
      style={[
        styles.base,
        { height: h, paddingHorizontal: size === "sm" ? 18 : 24, backgroundColor: bg },
        arrow && { paddingRight: 6, gap: 14 },
        variant === "secondary" && { borderWidth: 1, borderColor: c.borderStrong },
        variant === "primary" && !disabled && styles.lift,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text variant="bodyStrong" style={{ color: fg }}>{label}</Text>}
      {arrow && !loading ? (
        <View style={[styles.circle, { width: h - 12, height: h - 12, backgroundColor: variant === "primary" ? c.onInk : c.ink }]}>
          <ArrowRight color={variant === "primary" ? c.ink : c.onInk} size={18} />
        </View>
      ) : null}
    </Press>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.full, alignItems: "center", justifyContent: "center", flexDirection: "row" },
  circle: { borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  lift: { elevation: 3, shadowColor: "#141413", shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
});

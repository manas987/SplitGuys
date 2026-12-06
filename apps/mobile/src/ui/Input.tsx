import { type ReactNode, useState } from "react";
import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";
import { Text } from "./Text";
import { radius, type, useColors } from "./theme";

// label is always the a11y name; hideLabel drops the visible caption (search, split rows).
type Props = TextInputProps & { label: string; testID: string; error?: string; hint?: string; hideLabel?: boolean; leading?: ReactNode; trailing?: ReactNode };

export function Input({ label, error, hint, hideLabel, leading, trailing, style, onFocus, onBlur, ...rest }: Props) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      {hideLabel ? null : <Text variant="caption" color="textMuted">{label}</Text>}
      <View style={[styles.box, { backgroundColor: focused ? c.surface : c.bgSubtle, borderColor: error ? c.danger : focused ? c.accent : "transparent" }, style]}>
        {leading}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.textFaint}
          {...rest}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          style={[type.body, styles.input, { color: c.text }, rest.multiline && { textAlignVertical: "top", alignSelf: "stretch" }]}
        />
        {trailing}
      </View>
      {error ? <Text testID={`${rest.testID}-error`} variant="caption" color="danger">{error}</Text> : hint ? <Text variant="caption" color="textMuted">{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  box: { minHeight: 48, borderRadius: radius.md, borderWidth: 2, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 8 },
  input: { flex: 1, paddingVertical: 10 },
});

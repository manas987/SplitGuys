import { useState } from "react";
import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";
import { Text } from "./Text";
import { radius, type, useColors } from "./theme";

type Props = TextInputProps & { label: string; testID: string; error?: string };

export function Input({ label, error, style, onFocus, onBlur, ...rest }: Props) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text variant="caption" color="textMuted">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.textFaint}
        {...rest}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        style={[
          type.body,
          styles.input,
          { color: c.text, backgroundColor: focused ? c.surface : c.bgSubtle, borderColor: focused ? c.accent : "transparent" },
          style,
        ]}
      />
      {error ? <Text variant="caption" color="danger">{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  input: { height: 48, borderRadius: radius.md, borderWidth: 2, paddingHorizontal: 14 },
});

import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

type Props<T extends string> = { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; testID: string };

// testIDs: `${testID}-${value}` per option.
export function Segmented<T extends string>({ options, value, onChange, testID }: Props<T>) {
  const c = useColors();
  return (
    <View testID={testID} style={[styles.wrap, { backgroundColor: c.bgSubtle }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={`${testID}-${o.value}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.item, on && { backgroundColor: c.surface }]}
          >
            <Text variant="caption" color={on ? "text" : "textMuted"} style={{ fontWeight: "600" }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", borderRadius: radius.full, padding: 4 },
  item: { flex: 1, alignItems: "center", justifyContent: "center", height: 36, borderRadius: radius.full },
});

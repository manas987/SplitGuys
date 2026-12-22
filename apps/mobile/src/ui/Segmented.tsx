import { Pressable, StyleSheet, View } from "react-native";
import { haptic } from "./haptics";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

type Props<T extends string> = { options: { value: T; label: string; a11y?: string }[]; value: T; onChange: (v: T) => void; testID: string };

// testIDs: `${testID}-${value}` per option. Selected pill = raised surface + hairline so it reads in dark mode.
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
            accessibilityLabel={o.a11y ?? o.label}
            accessibilityState={{ selected: on }}
            onPress={() => { if (o.value === value) return; haptic.select(); onChange(o.value); }} // re-tapping wiped split values (hunt #17)
            style={[styles.item, { borderColor: on ? c.borderStrong : "transparent" }, on && { backgroundColor: c.surfaceRaised }]}
          >
            <Text variant="caption" color={on ? "text" : "textMuted"} style={{ fontWeight: "600" }} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", borderRadius: radius.full, padding: 4 },
  item: { flex: 1, alignItems: "center", justifyContent: "center", height: 36, borderRadius: radius.full, borderWidth: 1 },
});

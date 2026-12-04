import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { useColors } from "./theme";

type Props = { title: string; titleLines?: number; meta?: string; leading?: ReactNode; trailing?: ReactNode; onPress?: () => void; testID: string };

export function ListRow({ title, titleLines = 1, meta, leading, trailing, onPress, testID }: Props) {
  const c = useColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.bgSubtle }]}
    >
      {leading}
      <View style={styles.body}>
        <Text variant="bodyStrong" numberOfLines={titleLines}>{title}</Text>
        {meta ? <Text variant="caption" color="textMuted" numberOfLines={1}>{meta}</Text> : null}
      </View>
      {trailing}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14, minHeight: 64 },
  body: { flex: 1, gap: 2 },
});

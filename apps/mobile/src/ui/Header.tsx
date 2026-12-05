import { router } from "expo-router";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import X from "lucide-react-native/icons/x";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

// One rule (audit #13): modals (close) get a centered Inter title3; stack pages get a serif title1 under the back row.
export function Header({ title, right, close, testID = "header-back", onBack }: { title?: string; right?: ReactNode; close?: boolean; testID?: string; onBack?: () => void }) {
  const c = useColors();
  const Icon = close ? X : ArrowLeft;
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.row}>
        <IconButton testID={testID} label={close ? "Close" : "Back"} onPress={onBack ?? goBack}><Icon color={c.text} size={20} /></IconButton>
        <Text variant="title3" numberOfLines={1} style={styles.title}>{close ? (title ?? "") : ""}</Text>
        <View style={styles.right}>{right}</View>
      </View>
      {!close && title ? <Text variant="title1">{title}</Text> : null}
    </View>
  );
}

export function IconButton({ onPress, testID, label, children }: { onPress: () => void; testID: string; label: string; children: ReactNode }) {
  const c = useColors();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.icon, { backgroundColor: pressed ? c.bgSubtle : c.surface, borderColor: c.border }]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  icon: { width: 44, height: 44, borderRadius: radius.full, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, textAlign: "center" },
  right: { minWidth: 44, flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});

import { router } from "expo-router";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import X from "lucide-react-native/icons/x";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Press } from "./Press";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

/** Back, or Home when there is nothing to go back to (a cold-start deep link, hunt #25). */
export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

// One rule: modals (close) get a centered Inter title3; stack pages get a serif title1 under the back row.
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
    <Press testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} to={0.88}
      style={[styles.icon, { backgroundColor: c.surface, borderColor: c.border }]}>
      {children}
    </Press>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  icon: { width: 44, height: 44, borderRadius: radius.full, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, textAlign: "center" },
  right: { minWidth: 44, flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});

import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { space, useColors } from "./theme";

// scroll={false}: the child owns scrolling (FlatList/SectionList screens).
export function Screen({ children, testID, scroll = true, footer }: { children: ReactNode; testID?: string; scroll?: boolean; footer?: ReactNode }) {
  const c = useColors();
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.bg }]} edges={["top", "bottom"]}>
      {scroll ? (
        <ScrollView testID={testID} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View testID={testID} style={[styles.fill]}>{children}</View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space.xl, gap: space.lg, paddingBottom: 120 },
  fill: { flex: 1, paddingHorizontal: space.xl, paddingTop: space.xl, gap: space.lg },
  footer: { paddingHorizontal: space.xl, paddingVertical: space.md },
});

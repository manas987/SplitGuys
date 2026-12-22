import type { ReactNode } from "react";
import { KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { space, useColors } from "./theme";

type Refresh = { refreshing: boolean; onRefresh: () => void };

// scroll={false}: the child owns scrolling (FlatList/SectionList screens).
// keyboard={false}: screens without inputs (Home) keep their layout when some other field has the keyboard up.
// KeyboardAvoidingView keeps focused fields and the footer above the keyboard (edge-to-edge Android too).
export function Screen({ children, testID, scroll = true, footer, refresh, keyboard = true }: { children: ReactNode; testID?: string; scroll?: boolean; keyboard?: boolean; footer?: ReactNode; refresh?: Refresh }) {
  const c = useColors();
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.bg }]} edges={["top", "bottom"]}>
      <KeyboardAvoidingView behavior="padding" enabled={keyboard} style={styles.root}>
        {scroll ? (
          <ScrollView testID={testID} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
            refreshControl={refresh ? <RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} tintColor={c.textMuted} colors={[c.text]} progressBackgroundColor={c.surface} /> : undefined}>
            {children}
          </ScrollView>
        ) : (
          <View testID={testID} style={styles.fill}>{children}</View>
        )}
        {footer ? <View style={[styles.footer, { backgroundColor: c.bg }]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space.xl, gap: space.lg, paddingBottom: 120 },
  fill: { flex: 1, paddingHorizontal: space.xl, paddingTop: space.xl, gap: space.lg },
  footer: { paddingHorizontal: space.xl, paddingVertical: space.md },
});

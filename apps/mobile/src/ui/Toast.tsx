import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

type T = { message: string; action?: { label: string; onPress: () => void } };
let show: ((t: T) => void) | null = null;

/** Fire-and-forget success feedback; rendered by <ToastHost/> in the root layout. */
export const toast = (message: string, action?: T["action"]) => show?.({ message, action });

// Ink pill above the floating nav, auto-dismissed after 4 s (design-system §Toasts).
export function ToastHost() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [t, setT] = useState<(T & { key: number }) | null>(null);
  useEffect(() => {
    show = (x) => setT({ ...x, key: Date.now() });
    return () => { show = null; };
  }, []);
  useEffect(() => {
    if (!t) return;
    const id = setTimeout(() => setT(null), 4000);
    return () => clearTimeout(id);
  }, [t]);
  if (!t) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 92 }]}>
      <View testID="toast" accessibilityLiveRegion="polite" style={[styles.pill, { backgroundColor: c.ink }]}>
        <Text style={{ color: c.onInk, flexShrink: 1 }}>{t.message}</Text>
        {t.action ? (
          <Pressable testID="toast-action" accessibilityRole="button" hitSlop={10} onPress={() => { t.action!.onPress(); setT(null); }}>
            <Text variant="bodyStrong" style={{ color: c.onInk, textDecorationLine: "underline" }}>{t.action.label}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 16, borderRadius: radius.full, paddingHorizontal: 20, paddingVertical: 12, maxWidth: 480 },
});

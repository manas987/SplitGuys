import { pushToast, toastMs } from "@repo/core";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Keyboard, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

type T = { message: string; action?: { label: string; onPress: () => void } };
type Shown = T & { key: number };
let show: ((t: T) => void) | null = null;
let seq = 0;

/** Fire-and-forget success feedback; rendered by <ToastHost/> in the root layout. */
export const toast = (message: string, action?: T["action"]) => show?.({ message, action });

// Ink pills above the floating nav. Same rule as web (core pushToast): a new toast replaces plain ones,
// never an Undo toast; Undo lasts 8 s, others 4 s.
export function ToastHost() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [list, setList] = useState<Shown[]>([]);
  // Above the keyboard when it's open: under it the toast was hidden (hunt #98).
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const up = Keyboard.addListener("keyboardDidShow", (e) => setKb(e.endCoordinates.height));
    const down = Keyboard.addListener("keyboardDidHide", () => setKb(0));
    return () => { up.remove(); down.remove(); };
  }, []);
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    show = (x) => {
      const t: Shown = { ...x, key: ++seq };
      setList((l) => pushToast(l, t));
      AccessibilityInfo.announceForAccessibility(t.message); // a newly mounted live region isn't always read out
      const id = setTimeout(() => (timers.delete(id), setList((l) => l.filter((y) => y.key !== t.key))), toastMs(t));
      timers.add(id);
    };
    return () => {
      show = null;
      timers.forEach(clearTimeout);
    };
  }, []);
  if (!list.length) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom + 92, kb + 12) }]}>
      {list.map((t) => (
        <View key={t.key} testID="toast" accessibilityLiveRegion="polite" style={[styles.pill, { backgroundColor: c.ink }]}>
          <Text style={{ color: c.onInk, flexShrink: 1 }}>{t.message}</Text>
          {t.action ? (
            <Pressable testID="toast-action" accessibilityRole="button" hitSlop={10}
              onPress={() => { t.action!.onPress(); setList((l) => l.filter((y) => y.key !== t.key)); }}>
              <Text variant="bodyStrong" style={{ color: c.onInk, textDecorationLine: "underline" }}>{t.action.label}</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, alignItems: "center", gap: 8 },
  pill: { flexDirection: "row", alignItems: "center", gap: 16, borderRadius: radius.full, paddingHorizontal: 20, paddingVertical: 12, maxWidth: 480 },
});

import HandCoins from "lucide-react-native/icons/hand-coins";
import Plus from "lucide-react-native/icons/plus";
import { type ComponentType, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { interpolate, type SharedValue, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withDelay, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptic, Text, useColors } from "@/ui";

type Fab = { testID: string; label: string; Icon: ComponentType<{ color: string; size: number }>; onPress: () => void; primary?: boolean };

// Underdamped springs: the width overshoots past its target and wobbles back (rubber band), not a snap.
const MORPH = { mass: 0.9, stiffness: 220, damping: 11 };
const PRESS = { mass: 0.5, stiffness: 400, damping: 12 };

/** Splitwise-style floating actions, bottom right. Labelled pills at rest (so they read clearly);
 *  round icons while scrolling down the list (`compact`), labels back on scroll up. */
export function GroupFabs({ compact, onSettle, onAdd }: { compact: SharedValue<number>; onSettle?: () => void; onAdd: () => void }) {
  const insets = useSafeAreaInsets();
  const fabs: Fab[] = [
    ...(onSettle ? [{ testID: "group-settle", label: "Settle up", Icon: HandCoins, onPress: onSettle }] : []),
    { testID: "group-add-expense", label: "Add expense", Icon: Plus, onPress: onAdd, primary: true },
  ];
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", right: 20, bottom: insets.bottom + 20, alignItems: "flex-end", gap: 12 }}>
      {/* The bottom (primary) button moves first, the one above follows a beat later. */}
      {fabs.map((f, i) => <MorphFab key={f.testID} fab={f} compact={compact} delay={(fabs.length - 1 - i) * 60} />)}
    </View>
  );
}

function MorphFab({ fab: { testID, label, Icon, onPress, primary }, compact, delay }: { fab: Fab; compact: SharedValue<number>; delay: number }) {
  const c = useColors();
  const size = primary ? 56 : 48;
  const icon = primary ? 24 : 20;
  const pad = (size - icon) / 2; // fixed left padding keeps the icon centred when collapsed to a circle
  const filled = primary && c.bg === "#FFFFFF"; // dark mode: both FABs match the Settle up surface
  const fg = filled ? c.onInk : c.text;
  const [full, setFull] = useState(0); // measured width of the labelled pill
  const open = useSharedValue(1); // starts expanded (top of the list)
  const press = useSharedValue(1);

  // Runs on the UI thread whenever the scroll flips `compact`: spring straight to the new shape.
  useAnimatedReaction(() => compact.get(), (v, prev) => { if (v !== prev) open.set(withDelay(delay, withSpring(1 - v, MORPH))); });

  const body = useAnimatedStyle(() => {
    const p = open.get();
    // Overshoot past 1 stretches wider than the pill and squashes a touch flatter; undershoot below 0 pinches in.
    const stretch = p - Math.min(Math.max(p, 0), 1);
    return {
      width: full ? Math.max(size * 0.85, interpolate(p, [0, 1], [size, full])) : undefined,
      transform: [{ scaleX: press.get() }, { scaleY: press.get() * (1 - stretch * 0.5) }],
    };
  });
  const text = useAnimatedStyle(() => ({ opacity: interpolate(open.get(), [0.35, 1], [0, 1], "clamp") }));

  const row = { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: pad, paddingRight: 20, height: size } as const;
  return (
    <View>
      {/* Invisible copy at natural size: tells us how wide the open pill is. */}
      <View pointerEvents="none" style={[row, { position: "absolute", opacity: 0 }]} onLayout={(e) => setFull(e.nativeEvent.layout.width)}>
        <Icon color={fg} size={icon} /><Text variant="bodyStrong" numberOfLines={1}>{label}</Text>
      </View>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label}
        onPressIn={() => press.set(withSpring(0.92, PRESS))}
        onPressOut={() => press.set(withSpring(1, PRESS))}
        onPress={() => { haptic.tap(); onPress(); }}>
        <Animated.View style={[row, body, {
          overflow: "hidden", borderRadius: size / 2,
          backgroundColor: filled ? c.ink : c.surface, borderWidth: filled ? 0 : 1, borderColor: c.border, elevation: 6,
          shadowColor: "#141413", shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
        }]}>
          <Icon color={fg} size={icon} />
          <Animated.View style={text}><Text variant="bodyStrong" numberOfLines={1} style={{ color: fg }}>{label}</Text></Animated.View>
        </Animated.View>
      </Pressable>
    </View>
  );
}

/** Scroll tracking on the UI thread: `compact` flips to 1 while scrolling down past the header and back to 0
 *  when scrolling up or near the top. No React state, so the springs start on the same frame as the scroll. */
export function useFabScroll() {
  const compact = useSharedValue(0);
  const last = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    const y = e.contentOffset.y;
    if (Math.abs(y - last.get()) <= 6 && y >= 120) return; // ignore jitter
    const next = y > 120 && y > last.get() ? 1 : 0;
    if (next !== compact.get()) compact.set(next);
    last.set(y);
  });
  return { compact, onScroll };
}

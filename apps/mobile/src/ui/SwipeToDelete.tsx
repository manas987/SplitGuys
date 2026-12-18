import Trash from "lucide-react-native/icons/trash-2";
import type { ReactNode } from "react";
import { Pressable } from "react-native";
import Swipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { haptic } from "./haptics";
import { radius, useColors } from "./theme";

// Swipe a row left to reveal a red trash button; tap it to delete. The bin grows in as it's pulled.
// The swipe only claims the touch after a clear 40px leftward pull (default is 10px either way), so a
// slightly diagonal scroll is taken by the list first. Rightward drags never activate (nothing on the left).
export function SwipeToDelete({ onDelete, enabled = true, testID, children }: { onDelete: () => void; enabled?: boolean; testID: string; children: ReactNode }) {
  if (!enabled) return <>{children}</>;
  return (
    <Swipeable friction={1.6} rightThreshold={40} overshootRight={false} onSwipeableWillOpen={haptic.tap}
      dragOffsetFromRight={-40} dragOffsetFromLeft={9999}
      renderRightActions={(progress, _t, swipe) => <Bin progress={progress} testID={testID} onPress={() => { swipe.close(); haptic.warn(); onDelete(); }} />}>
      {children}
    </Swipeable>
  );
}

function Bin({ progress, onPress, testID }: { progress: SharedValue<number>; onPress: () => void; testID: string }) {
  const c = useColors();
  const grow = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0, 0.5, 1], [0, 0.6, 1]), transform: [{ scale: interpolate(progress.value, [0, 1], [0.6, 1], "clamp") }] }));
  return (
    <Animated.View style={[{ width: 76, paddingLeft: 8, justifyContent: "center" }, grow]}>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel="Delete" onPress={onPress}
        style={{ flex: 1, marginVertical: 4, borderRadius: radius.md, backgroundColor: c.danger, alignItems: "center", justifyContent: "center" }}>
        {/* bg on danger reads in both modes (white on dark-mode coral didn't) */}
        <Trash color={c.bg} size={20} />
      </Pressable>
    </Animated.View>
  );
}

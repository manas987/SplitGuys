import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

const APress = Animated.createAnimatedComponent(Pressable);
const SPRING = { mass: 0.5, stiffness: 420, damping: 14 };

// Pressable that squishes on touch and springs back with a little overshoot. UI thread only.
export function Press({ style, to = 0.96, onPressIn, onPressOut, ...rest }: Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle>; to?: number }) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return (
    <APress
      {...rest}
      onPressIn={(e) => { s.set(withSpring(to, SPRING)); onPressIn?.(e); }}
      onPressOut={(e) => { s.set(withSpring(1, SPRING)); onPressOut?.(e); }}
      style={[style, anim]}
    />
  );
}

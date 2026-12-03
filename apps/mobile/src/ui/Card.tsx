import type { ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import { radius, useColors } from "./theme";

export function Card({ children, style, testID }: { children: ReactNode; style?: ViewStyle; testID?: string }) {
  const c = useColors();
  return (
    <View testID={testID} style={[{ backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: radius.lg, overflow: "hidden" }, style]}>
      {children}
    </View>
  );
}

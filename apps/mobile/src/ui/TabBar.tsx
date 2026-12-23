import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/tabs";
import Plus from "lucide-react-native/icons/plus";
import { StyleSheet, View } from "react-native";
import { haptic } from "./haptics";
import { Press } from "./Press";
import { radius, useColors } from "./theme";

// Floating pill, icons only, no active circle: the active icon is full strength, others dimmed.
// Light: white bar + black "+". Dark: near-black bar + white "+". Both get a hairline border.
// The `add` route is a round button that pushes the expense form instead of switching tabs.
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const c = useColors();
  const isDark = c.bg !== "#FFFFFF";
  const bar = isDark ? c.surface : "#FFFFFF";
  const ink = "#141413", on = "#FFFFFF";
  const fg = isDark ? on : ink; // icons
  const fab = isDark ? on : ink; // "+" circle
  return (
    <View style={[styles.bar, { bottom: 12 + insets.bottom, backgroundColor: bar, borderWidth: 1, borderColor: isDark ? c.borderStrong : c.border }]}>
      {state.routes.map((route, i) => {
        const { options } = descriptors[route.key]!;
        const focused = i === state.index;
        if (route.name === "add") {
          return (
            <Press key={route.key} testID="fab-add" accessibilityRole="button" accessibilityLabel="Add expense" to={0.86}
              onPress={() => { haptic.tap(); router.navigate("/expenses/new"); }} style={[styles.add, { backgroundColor: fab }]}>
              <Plus color={isDark ? ink : on} size={26} strokeWidth={2.5} />
            </Press>
          );
        }
        const onPress = () => {
          const e = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!focused && !e.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Press key={route.key} testID={options.tabBarButtonTestID} accessibilityRole="tab" accessibilityLabel={options.title}
            accessibilityState={{ selected: focused }} onPress={onPress} to={0.86}
            style={styles.item}>
            <View style={{ opacity: focused ? 1 : 0.45 }}>{options.tabBarIcon?.({ focused, color: fg, size: 22 })}</View>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute", left: 16, right: 16, height: 64, borderRadius: radius.full, paddingHorizontal: 8,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    elevation: 8, shadowColor: "#141413", shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 8 },
  },
  item: { width: 48, height: 48, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  add: { width: 56, height: 56, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});

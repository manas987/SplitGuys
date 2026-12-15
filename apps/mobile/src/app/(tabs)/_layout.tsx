import { router, Tabs } from "expo-router";
import Activity from "lucide-react-native/icons/activity";
import House from "lucide-react-native/icons/house";
import Plus from "lucide-react-native/icons/plus";
import User from "lucide-react-native/icons/user";
import Users from "lucide-react-native/icons/users";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptic } from "@/ui/haptics";
import { fonts, radius, useColors } from "@/ui/theme";

// Floating pill tab bar: Home, Groups, [+ FAB], Activity, Account.
export default function TabsLayout() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenListeners={{ tabPress: () => haptic.select() }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.text,
        tabBarInactiveTintColor: c.textMuted,
        tabBarLabelStyle: { fontFamily: fonts.sansSemi, fontSize: 12 },
        // 12 above the gesture bar / home indicator, not above the screen edge.
        tabBarStyle: [styles.bar, { bottom: 12 + insets.bottom, backgroundColor: c.surface, borderColor: c.border }],
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarButtonTestID: "tab-home", tabBarIcon: ({ color }) => <House color={color} size={20} /> }} />
      <Tabs.Screen name="groups" options={{ title: "Groups", tabBarButtonTestID: "tab-groups", tabBarIcon: ({ color }) => <Users color={color} size={20} /> }} />
      <Tabs.Screen
        name="add"
        listeners={{ tabPress: (e) => { e.preventDefault(); haptic.tap(); router.push("/expenses/new"); } }}
        options={{
          title: "Add expense",
          tabBarButton: (props) => (
            <Pressable testID="fab-add" accessibilityRole="button" accessibilityLabel="Add expense" onPress={props.onPress} style={styles.fabSlot}>
              <View style={[styles.fab, { backgroundColor: c.ink }]}>
                <Plus color={c.onInk} size={26} />
              </View>
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen name="activity" options={{ title: "Activity", tabBarButtonTestID: "tab-activity", tabBarIcon: ({ color }) => <Activity color={color} size={20} /> }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarButtonTestID: "tab-account", tabBarIcon: ({ color }) => <User color={color} size={20} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute", height: 64, marginHorizontal: 16, borderRadius: radius.full,
    borderWidth: 1, borderTopWidth: 1, paddingBottom: 0, elevation: 4,
    shadowColor: "#141413", shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  fabSlot: { flex: 1, alignItems: "center", justifyContent: "center" },
  fab: { width: 56, height: 56, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});

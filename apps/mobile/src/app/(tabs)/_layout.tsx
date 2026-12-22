import { Tabs } from "expo-router";
import Activity from "lucide-react-native/icons/activity";
import House from "lucide-react-native/icons/house";
import User from "lucide-react-native/icons/user";
import Users from "lucide-react-native/icons/users";
import { haptic } from "@/ui/haptics";
import { TabBar } from "@/ui/TabBar";
import { useColors } from "@/ui/theme";

// Dark floating pill tab bar (src/ui/TabBar.tsx): Home, Groups, [+], Activity, Account.
export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenListeners={{ tabPress: () => haptic.select() }}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarButtonTestID: "tab-home", tabBarIcon: ({ color }) => <House color={color} size={20} /> }} />
      <Tabs.Screen name="groups" options={{ title: "Groups", tabBarButtonTestID: "tab-groups", tabBarIcon: ({ color }) => <Users color={color} size={20} /> }} />
      <Tabs.Screen name="add" options={{ title: "Add expense" }} />
      <Tabs.Screen name="activity" options={{ title: "Activity", tabBarButtonTestID: "tab-activity", tabBarIcon: ({ color }) => <Activity color={color} size={20} /> }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarButtonTestID: "tab-account", tabBarIcon: ({ color }) => <User color={color} size={20} /> }} />
    </Tabs>
  );
}

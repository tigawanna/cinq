import { Tabs } from "expo-router";
import { FloatingTabBar } from "@/components/shared/ui/FloatingTabBar";

export const unstable_settings = { anchor: "index" };

/**
 * Lists | Calendar | Discover | Settings. The app opens on your lists, or on Discover while
 * they are empty (see ListsScreen).
 */
export default function TabsLayout() {
  return (
    <Tabs
      // Back from another tab returns to the lists (the anchor).
      backBehavior="initialRoute"
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: "Lists" }} />
      <Tabs.Screen name="calendar" options={{ title: "Calendar" }} />
      <Tabs.Screen name="discover" options={{ title: "Discover" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}

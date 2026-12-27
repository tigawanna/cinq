import { Tabs } from "expo-router";
import { FloatingTabBar } from "@/components/shared/ui/FloatingTabBar";

export const unstable_settings = { anchor: "index" };

/** Discover | Lists | Calendar | Settings. The app opens on Discover. */
export default function TabsLayout() {
  return (
    <Tabs
      // Back from another tab returns to Discover (the anchor).
      backBehavior="initialRoute"
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: "Discover" }} />
      <Tabs.Screen name="lists" options={{ title: "Lists" }} />
      <Tabs.Screen name="calendar" options={{ title: "Calendar" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}

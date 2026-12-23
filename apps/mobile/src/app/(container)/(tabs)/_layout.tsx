import { Tabs } from "expo-router";
import { FloatingTabBar } from "@/components/shared/ui/FloatingTabBar";

export const unstable_settings = { anchor: "index" };

/** Lists | Discover | Settings. Discover stays the landing tab in the middle. */
export default function TabsLayout() {
  return (
    <Tabs
      // Back from Lists/Settings returns to Discover (the anchor), not the first tab.
      backBehavior="initialRoute"
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="watchlist" options={{ title: "Lists" }} />
      <Tabs.Screen name="index" options={{ title: "Discover" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}

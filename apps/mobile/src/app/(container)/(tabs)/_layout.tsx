import { Tabs } from "expo-router";
import { FloatingTabBar } from "@/components/shared/ui/FloatingTabBar";

export const unstable_settings = { anchor: "index" };

/** Watchlist | Discover | Settings. Discover stays the landing tab in the middle. */
export default function TabsLayout() {
  return (
    <Tabs
      // Back from Watchlist/Settings returns to Discover (the anchor), not the first tab.
      backBehavior="initialRoute"
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="watchlist" options={{ title: "Watchlist" }} />
      <Tabs.Screen name="index" options={{ title: "Discover" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}

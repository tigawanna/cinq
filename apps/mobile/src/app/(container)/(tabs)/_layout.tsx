import { Tabs } from "expo-router";
import { useWindowDimensions } from "react-native";
import { FloatingTabBar } from "@/components/shared/ui/FloatingTabBar";
import { navigationPlace } from "@/components/shared/ui/navigation-place";
import { BottomTabs, SideTabs } from "@/components/shared/ui/NavigationFrame";
import { SideNavigation } from "@/components/shared/ui/SideNavigation";
import { TABS } from "@/components/shared/ui/tab-items";
import { NavigationContext } from "@/hooks/use-window-size";

export const unstable_settings = { anchor: "index" };

/** Discover | Lists | Calendar | Settings. The app opens on Discover. The tabs are at the side in a wide window. */
export default function TabsLayout() {
  const { width, height } = useWindowDimensions();
  return (
    <NavigationContext value={navigationPlace(width, height)}>
      <Tabs
        // Back from another tab returns to Discover (the anchor).
        backBehavior="initialRoute"
        // Tabs that are not in view wait, so that a turn only has to draw the one that is.
        activityEnabled
        layout={({ state, navigation, children }) => (
          <SideTabs
            tabs={(hasNames) => (
              <SideNavigation state={state} navigation={navigation} hasNames={hasNames} />
            )}
          >
            {children}
          </SideTabs>
        )}
        tabBar={(props) => (
          <BottomTabs>
            <FloatingTabBar {...props} />
          </BottomTabs>
        )}
        screenOptions={{ headerShown: false }}
      >
        {TABS.map(({ name, label }) => (
          <Tabs.Screen key={name} name={name} options={{ title: label }} />
        ))}
      </Tabs>
    </NavigationContext>
  );
}

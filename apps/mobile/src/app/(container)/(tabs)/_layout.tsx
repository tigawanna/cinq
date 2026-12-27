import { Tabs } from "expo-router";
import { useWindowDimensions } from "react-native";
import { FloatingTabBar } from "@/components/shared/ui/FloatingTabBar";
import { navigationPlace } from "@/components/shared/ui/navigation-place";
import { SideNavigation } from "@/components/shared/ui/SideNavigation";
import { CoveredWhileTurning } from "@/components/shared/ui/TurnCover";
import { NavigationContext } from "@/hooks/use-window-size";

export const unstable_settings = { anchor: "index" };

/** Discover | Lists | Calendar | Settings. The app opens on Discover. The tabs are at the side in a wide window. */
export default function TabsLayout() {
  const { width, height } = useWindowDimensions();
  const place = navigationPlace(width, height);
  return (
    <NavigationContext value={place}>
      <CoveredWhileTurning>
        <Tabs
          // Back from another tab returns to Discover (the anchor).
          backBehavior="initialRoute"
          tabBar={(props) =>
            place === "bottom" ? <FloatingTabBar {...props} /> : <SideNavigation {...props} hasNames={place === "sidebar"} />
          }
          screenOptions={{ headerShown: false, tabBarPosition: place === "bottom" ? "bottom" : "left" }}
        >
          <Tabs.Screen name="index" options={{ title: "Discover" }} />
          <Tabs.Screen name="lists" options={{ title: "Lists" }} />
          <Tabs.Screen name="calendar" options={{ title: "Calendar" }} />
          <Tabs.Screen name="settings" options={{ title: "Settings" }} />
        </Tabs>
      </CoveredWhileTurning>
    </NavigationContext>
  );
}

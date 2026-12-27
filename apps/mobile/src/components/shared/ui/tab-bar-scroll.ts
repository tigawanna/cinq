import { useEffect, useState } from "react";
import { AccessibilityInfo, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { Easing, makeMutable, withTiming } from "react-native-reanimated";
import { createScrollDirection } from "./scroll-direction";

/** 0 when the tab bar is there, 1 when it is away. */
export const tabBarAway = makeMutable(0);

let isAway = false;

export function setTabBarAway(next: boolean) {
  if (next === isAway) return;
  isAway = next;
  tabBarAway.set(withTiming(next ? 1 : 0, { duration: next ? 200 : 250, easing: Easing.out(Easing.cubic) }));
}

const showTabBar = () => setTabBarAway(false);

// A screen reader reads the bar from any place in a list, so then it stays.
let isRead = false;
void AccessibilityInfo.isScreenReaderEnabled().then((next) => {
  isRead = next;
});
AccessibilityInfo.addEventListener("screenReaderChanged", (next) => {
  isRead = next;
  if (next) showTabBar();
});

/**
 * The `onScroll` of a list under the tab bar: the bar leaves while you scroll further, and is back as soon
 * as you scroll the other way. `room` is what the list keeps free for the bar.
 */
export function useTabBarScroll(room: number) {
  const [direction] = useState(createScrollDirection);
  // Another list starts with the bar.
  useEffect(() => {
    showTabBar();
    return showTabBar;
  }, []);
  return ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = direction({
      offset: nativeEvent.contentOffset.y,
      window: nativeEvent.layoutMeasurement.height,
      content: nativeEvent.contentSize.height,
      room,
    });
    if (next) setTabBarAway(next === "further" && !isRead);
  };
}

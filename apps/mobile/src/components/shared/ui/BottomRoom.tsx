import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import { useTurnedInsets } from "@/store/window-insets-store";
import { TurnHeight } from "./TurnHeight";

/**
 * What the buttons of the system take at the bottom, upright and on its side, where they can be beside the page.
 *
 * With the size that comes along with the insets. `useWindowDimensions` is some frames earlier, and the room for
 * one way was taken for that of the other in between: the tab bar jumped up and down after each turn.
 */
export function useBottomRoom() {
  const { width, height } = useSafeAreaFrame();
  const { bottom } = useSafeAreaInsets();
  const turned = useTurnedInsets()?.bottom ?? bottom;
  return height >= width ? { upright: bottom, side: turned } : { upright: turned, side: bottom };
}

/** Below a footer, in place of a padding: it is right at once after a turn. */
export function BottomRoom() {
  return <TurnHeight {...useBottomRoom()} />;
}

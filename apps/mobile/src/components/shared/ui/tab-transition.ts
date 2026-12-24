import { FadeInLeft, FadeInRight } from "react-native-reanimated";

/** Entering animation for a tab's content: it slides in from the side of the tab you picked. */
export function tabEntering(fromRight: boolean, reduceMotion: boolean) {
  if (reduceMotion) return undefined;
  return (fromRight ? FadeInRight : FadeInLeft).duration(260);
}

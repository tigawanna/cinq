import { FadeInLeft, FadeInRight } from "react-native-reanimated";
import type { MediaType } from "@/data-access-layer/tmdb/types";

/**
 * Entering animation for content keyed by media type: Shows (right segment)
 * slides in from the right, Movies from the left, matching the switch.
 */
export function mediaTypeEntering(type: MediaType, reduceMotion: boolean) {
  if (reduceMotion) return undefined;
  return (type === "tv" ? FadeInRight : FadeInLeft).duration(260);
}

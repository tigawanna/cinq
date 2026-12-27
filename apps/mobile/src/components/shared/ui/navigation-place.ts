/** Where the tabs are: a bar at the bottom, a strip of icons at the side, or a sidebar with their names. */
export type NavigationPlace = "bottom" | "strip" | "sidebar";

export const NAVIGATION_WIDTH: Record<NavigationPlace, number> = { bottom: 0, strip: 88, sidebar: 224 };

/** From here on the strip leaves enough beside it for two panes. Material calls this "expanded". */
const STRIP_FROM = 840;
/** A Chromebook, or a large window. Material calls this "large". */
const SIDEBAR_FROM = 1200;
/** Lower than this the tabs don't fit under each other. */
const MIN_HEIGHT = 480;
/**
 * An unfolded phone is nearly square, at most 1.2. There the strip would push the two panes off the fold, so
 * the bar stays at the bottom. A tablet on its side starts at 1.33.
 */
const MIN_SHAPE = 1.3;

export function navigationPlace(width: number, height: number): NavigationPlace {
  if (width < STRIP_FROM || height < MIN_HEIGHT || width / height < MIN_SHAPE) return "bottom";
  return width >= SIDEBAR_FROM ? "sidebar" : "strip";
}

import { createContext, useContext } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NAVIGATION_WIDTH, type NavigationPlace } from "@/components/shared/ui/navigation-place";

/** From here on there is room for two columns. Material calls this window size "expanded". */
const WIDE = 840;
/** From here on things that are stacked on a phone fit beside each other ("medium"). */
const MEDIUM = 600;
/** A phone on its side, or half a split screen. */
export const SHORT = 480;
/**
 * From here on two screens fit side by side. Lower than Material's 840, so that it includes the inner screen
 * of every foldable we know. Both halves are equally wide, which puts the fold between them.
 */
const TWO_PANE = 670;

/** The width of the pane something is in, or null when it has the whole window. See `PaneWidth`. */
export const PaneWidthContext = createContext<number | null>(null);

/** Where the tabs are around this screen. A screen above the tabs has none beside it. */
export const NavigationContext = createContext<NavigationPlace>("bottom");

/**
 * The room the app has, which is not the size of the device: it may be folded, turned, or in a
 * window or split screen. Without the sides that app/(container)/_layout.tsx keeps free, and without the tabs
 * when they are at the side.
 * In one of two panes, it is the width of that pane.
 */
export function useWindowSize() {
  const { width: full, height, fontScale } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const pane = useContext(PaneWidthContext);
  const navigation = useContext(NavigationContext);
  const width = pane ?? full - left - right - NAVIGATION_WIDTH[navigation];
  const isShort = height < SHORT;
  return {
    width,
    height,
    fontScale,
    isWide: width >= WIDE,
    isMedium: width >= MEDIUM,
    isShort,
    isTwoPane: pane === null && width >= TWO_PANE && !isShort,
  };
}

/** Keeps content from stretching over a wide window. For a view or a list's `contentContainerStyle`. */
export const contentWidth = StyleSheet.create({
  /** A form or a message. */
  form: { width: "100%", maxWidth: 480, alignSelf: "center" },
  /** Rows and text. */
  rows: { width: "100%", maxWidth: 720, alignSelf: "center" },
  /** A page with two columns. */
  page: { width: "100%", maxWidth: 1100, alignSelf: "center" },
});

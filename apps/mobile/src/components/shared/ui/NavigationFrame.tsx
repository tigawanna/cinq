import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { navigationPlace, NAVIGATION_WIDTH } from "./navigation-place";

/** More than rounding can make of a width. */
const MARGIN = 8;

/** The window as it is when it lies on its side, and where the tabs are then. */
function useOnItsSide() {
  const { width, height } = useWindowDimensions();
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  return { long, short, place: navigationPlace(long, short) };
}

/**
 * The page with the tabs beside it. After a turn Android lays out the old views first, and the app hears of it
 * some frames later. So the tabs are always in here, and layout alone decides whether there is room: the page
 * takes the width of the upright window first, and only what is left goes to the tabs.
 */
export function SideTabs({ tabs, children }: { tabs: (hasNames: boolean) => ReactNode; children: ReactNode }) {
  const { short, place } = useOnItsSide();
  return (
    <View style={styles.row}>
      <View style={[styles.side, { maxWidth: NAVIGATION_WIDTH[place] }]}>
        {place === "bottom" ? null : tabs(place === "sidebar")}
      </View>
      <View style={[styles.page, { flexBasis: short + MARGIN }]}>{children}</View>
    </View>
  );
}

/**
 * The tabs at the bottom, which are gone by layout alone when the ones at the side are there: a square as wide
 * as the page then fills the whole column, and leaves nothing for them.
 */
export function BottomTabs({ children }: { children: ReactNode }) {
  const { long, short, place } = useOnItsSide();
  return (
    <View pointerEvents="box-none" style={[styles.column, { height: (place === "bottom" ? long : short) + MARGIN }]}>
      <View pointerEvents="none" style={styles.square} />
      <View pointerEvents="box-none" style={styles.rest}>
        <View pointerEvents="box-none" style={styles.bottom}>
          {children}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row" },
  side: { flexBasis: 0, flexGrow: 1000, flexShrink: 0, overflow: "hidden" },
  page: { flexGrow: 1, flexShrink: 1 },
  column: { position: "absolute", left: 0, right: 0, bottom: 0 },
  square: { width: "100%", aspectRatio: 1, flexShrink: 0 },
  rest: { flex: 1 },
  /** What is left can be a few points, so this is many times as high. */
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, height: "5000%", overflow: "hidden" },
});

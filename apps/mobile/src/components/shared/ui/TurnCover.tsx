import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useTheme } from "react-native-paper";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

/** Long enough for the list to have its new columns, at the place where it was. */
const HOLD = 100;
const FADE = 300;
/** What rounding may make of a width that is still the same. */
const TOLERANCE = 2;

const IsCoveredContext = createContext(false);

/**
 * Hides everything in it while the phone is turned or unfolded: the tabs, which may go from the bottom to the
 * side, and the page beside them. A list in it needs no cover of its own.
 */
export function CoveredWhileTurning({ children }: { children: ReactNode }) {
  return (
    // Not merged with what is around it, or the raised tab bar could be drawn above the cover.
    <View style={styles.page} collapsable={false}>
      <IsCoveredContext value>{children}</IsCoveredContext>
      <Cover />
    </View>
  );
}

/** The same for only a list, on a page without a cover. */
export function TurnCover() {
  return useContext(IsCoveredContext) ? null : <Cover />;
}

/**
 * Lies over what is around it, and hides it while the phone is turned or unfolded.
 *
 * Android gives everything its new width at once, and only then tells the app, which needs some frames for the
 * new columns. Until then the old rows are stretched. No code of ours runs in that time, so the cover comes
 * from layout alone: it fills the room that is there now and wasn't at the last width we know. Then it stays
 * until the list is ready, and fades away.
 */
function Cover() {
  const { colors } = useTheme();
  // Changes together with the page, which can be later than our own `onLayout`.
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState<number | null>(null);
  const [isTurning, setIsTurning] = useState(false);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!isTurning) return;
    opacity.set(1);
    opacity.set(withDelay(HOLD, withTiming(0, { duration: FADE, easing: Easing.out(Easing.quad) })));
    const timer = setTimeout(() => setIsTurning(false), HOLD + FADE + 50);
    return () => clearTimeout(timer);
  }, [isTurning, width, windowWidth, opacity]);

  // Ready for the next turn. It covers nothing by now.
  useLayoutEffect(() => {
    if (!isTurning) opacity.set(1);
  }, [isTurning, opacity]);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const color = { backgroundColor: colors.surface };

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.frame, fade]}
      onLayout={({ nativeEvent }) => {
        const now = nativeEvent.layout.width;
        if (width !== null && Math.abs(now - width) > TOLERANCE) {
          opacity.set(1);
          setIsTurning(true);
        }
        setWidth(now);
      }}
    >
      {isTurning ? <View style={[StyleSheet.absoluteFill, color]} /> : null}
      {width === null ? null : (
        <>
          {/* Wider than it was: what is left of the row. */}
          <View style={styles.row}>
            <View style={{ width: width + TOLERANCE, flexShrink: 0 }} />
            <View style={styles.rest}>
              <View style={[styles.wider, color]} />
            </View>
          </View>
          {/* Narrower: a square as wide as the list no longer fills a column of the old width. */}
          <View style={[styles.column, { height: width - TOLERANCE }]}>
            <View style={styles.square} />
            <View style={styles.rest}>
              <View style={[styles.narrower, color]} />
            </View>
          </View>
        </>
      )}
    </Animated.View>
  );
}

// The rest is only the difference, so the cover in it is many times as large. The frame cuts it off.
const styles = StyleSheet.create({
  page: { flex: 1 },
  frame: { overflow: "hidden" },
  row: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, flexDirection: "row" },
  column: { position: "absolute", top: 0, left: 0, right: 0 },
  rest: { flex: 1 },
  square: { width: "100%", aspectRatio: 1, flexShrink: 0 },
  wider: { position: "absolute", top: 0, bottom: 0, right: 0, width: "5000%" },
  narrower: { position: "absolute", left: 0, right: 0, bottom: 0, height: "5000%" },
});

import { useEffect, useLayoutEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useTheme } from "react-native-paper";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useTurnedInsets } from "@/store/window-insets-store";
import { navigationPlace, NAVIGATION_WIDTH } from "./navigation-place";
import { PlaceholderCards, type PlaceholderShape } from "./PlaceholderCards";

/** Long enough for the list to be at the place where it was. */
const HOLD = 50;
const FADE = 200;
/** What rounding may make of a width that is still the same. */
const TOLERANCE = 2;
/** Longer than any window is high. */
const FAR = 3000;

/**
 * Lies over a list, and shows empty cards instead of it while the phone is turned or unfolded.
 *
 * Android gives everything its new width at once, and only then tells the app, which needs some frames for the
 * new columns. Until then the old rows are stretched. No code of ours runs in that time, so the cover comes
 * from layout alone: it fills the room that is there now and wasn't at the last width we know. Then it stays
 * until the list is ready, and fades away.
 */
export function TurnCover({ shape }: { shape: PlaceholderShape }) {
  const { colors } = useTheme();
  // Changes together with the list, which can be later than our own `onLayout`.
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const turned = useTurnedInsets();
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

  // What a turn makes of the width, less the tabs and the free sides that come beside the list.
  const long = Math.max(windowWidth, windowHeight);
  const short = Math.min(windowWidth, windowHeight);
  const sides = turned ? turned.left + turned.right : 0;
  const turnedWidth = (width ?? 0) + long - short - NAVIGATION_WIDTH[navigationPlace(long, short)] - sides;

  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  const color = { backgroundColor: colors.surface };

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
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
      {isTurning ? (
        <View style={[StyleSheet.absoluteFill, color]}>
          <PlaceholderCards shape={shape} />
        </View>
      ) : null}
      {width === null ? null : (
        <>
          {/* Wider than it was: what is left of the row. How wide isn't known here, so it is what a turn gives. */}
          <View style={styles.row}>
            <View style={{ width: width + TOLERANCE, flexShrink: 0 }} />
            <View style={styles.rest}>
              <View style={[styles.wider, color, { left: -(width + TOLERANCE) }]}>
                <PlaceholderCards shape={shape} style={{ width: turnedWidth }} />
              </View>
            </View>
          </View>
          {/* Narrower: a square as wide as the list no longer fills a column of the old width. */}
          <View style={[styles.column, { height: width - TOLERANCE }]}>
            <View style={styles.square} />
            <View style={styles.rest}>
              <View style={[styles.narrower, color]}>
                <View style={[styles.fromTop, { height: width - TOLERANCE + FAR }]}>
                  <PlaceholderCards shape={shape} />
                </View>
              </View>
            </View>
          </View>
        </>
      )}
    </Animated.View>
  );
}

// The rest is only the difference, so the cover in it is many times as large. The frame cuts it off.
const styles = StyleSheet.create({
  frame: { overflow: "hidden" },
  row: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, flexDirection: "row" },
  column: { position: "absolute", top: 0, left: 0, right: 0 },
  rest: { flex: 1 },
  square: { width: "100%", aspectRatio: 1, flexShrink: 0 },
  wider: { position: "absolute", top: 0, bottom: 0, width: "5000%", overflow: "hidden" },
  narrower: { position: "absolute", left: 0, right: 0, bottom: -FAR, height: "10000%", overflow: "hidden" },
  /** The old width is where the column ends, so this starts at the top of the list. */
  fromTop: { position: "absolute", left: 0, right: 0, bottom: 0 },
});

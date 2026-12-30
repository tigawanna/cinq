import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState, type ComponentType } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { G, Path, type GProps } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { Glasses, GLASSES } from "@/components/shared/icons/Glasses";
import { SPLASH } from "@/hooks/theme/brand";
import { t } from "@/locales/text";

// `matrix` is the native prop behind `transform`; the types leave it out.
const AnimatedG = Animated.createAnimatedComponent(G as ComponentType<GProps & { matrix?: number[] }>);
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The other half of a red/cyan 3D image. */
const CYAN = "#19D3E0";

/**
 * The colours drift apart and back, always slowly and without jumps: saturated
 * red that flickers can trigger seizures. `split` is in dp, times are in ms.
 */
const DRIFT = { split: 6, quarter: 1600, rest: 700 };
/** With reduced motion on it still moves, so the app doesn't look stuck: less far, and slower. */
const GENTLE_DRIFT = { split: 2.5, quarter: 3000, rest: 1200 };

/**
 * Reanimated drops animations when reduced motion is on. These opt out, because
 * this screen picks its own calmer version below.
 */
const KEEP = ReduceMotion.Never;

const SCALE = SPLASH.logoWidth / GLASSES.width;
const LENS = GLASSES.clearLens;
/** Splash-coloured sheet with the clear lens cut out of it. */
const SHEET_WITH_HOLE = `M-3500 -3500H4500V4500H-3500Z${LENS.path}`;

type Size = { width: number; height: number };

/**
 * The view through the clear lens: at 0 it is the still logo with a see-through
 * lens, at 1 the lens is larger than the screen and only the app is left.
 */
function LensZoom({ size, zoom }: { size: Size; zoom: { value: number } }) {
  const { width, height } = size;
  // Big enough for the lens to clear the corners of the screen.
  const maxZoom = (1.1 * Math.hypot(width, height)) / 2 / (LENS.halfHeight * SCALE);
  const startX = (LENS.x - GLASSES.center) * SCALE;
  const startY = (LENS.y - GLASSES.center) * SCALE;

  const animatedProps = useAnimatedProps(() => {
    // Exponential, so it feels like moving forward at a steady speed.
    const scale = SCALE * Math.pow(maxZoom, zoom.value);
    const x = width / 2 + startX * (1 - zoom.value);
    const y = height / 2 + startY * (1 - zoom.value);
    return { matrix: [scale, 0, 0, scale, x - scale * LENS.x, y - scale * LENS.y] };
  });
  // The red melts into the slate as it grows: a screen full of bright red is a flash.
  const redProps = useAnimatedProps(() => ({
    fillOpacity: interpolate(zoom.value, [0.08, 0.4], [1, 0], "clamp"),
  }));

  return (
    <Svg width={width} height={height}>
      <AnimatedG animatedProps={animatedProps}>
        <Path d={SHEET_WITH_HOLE} fill={SPLASH.background} fillRule="evenodd" />
        <AnimatedPath animatedProps={redProps} d={GLASSES.path} fill={SPLASH.logo} fillRule="evenodd" />
      </AnimatedG>
    </Svg>
  );
}

/**
 * Covers the app while it opens. Its first frame is the native splash screen,
 * so the switch can't be seen; then the logo drifts apart into red and cyan,
 * like a 3D film without the glasses.
 *
 * It leaves in two steps. On `settle` the logo comes back together and calls
 * `onSettled`: mount the app then, because mounting can hold up the UI thread
 * and must not freeze the logo halfway. On `done` the view flies through the
 * clear lens into the app underneath.
 *
 * With reduced motion the drift is smaller and slower, and it fades out instead.
 */
export function StartupScreen({
  settle,
  onSettled,
  done,
}: {
  /** The app is ready to be mounted. */
  settle: boolean;
  onSettled: () => void;
  /** The app is mounted underneath. */
  done: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const [size, setSize] = useState<Size | null>(null);
  const [gone, setGone] = useState(false);
  const drift = useSharedValue(0);
  const zoom = useSharedValue(0);
  const zooming = useSharedValue(false);
  const lensClosed = useSharedValue(1);
  const visible = useSharedValue(1);
  const { split, quarter, rest } = reduceMotion ? GENTLE_DRIFT : DRIFT;

  useEffect(() => {
    if (settle) {
      // Takes only as long as the logo is apart, so a quick start isn't held up.
      const duration = 1 + 600 * Math.abs(drift.get());
      drift.set(withTiming(0, { duration, easing: Easing.inOut(Easing.sin), reduceMotion: KEEP }, () => {
        "worklet";
        scheduleOnRN(onSettled);
      }));
      return;
    }
    const to = (value: number, duration: number) =>
      withTiming(value, { duration, easing: Easing.inOut(Easing.sin), reduceMotion: KEEP });
    drift.set(withRepeat(
      withSequence(KEEP, to(1, quarter), to(-1, quarter * 2), to(0, quarter), withDelay(rest, to(0, 1), KEEP)),
      -1,
      false,
      undefined,
      KEEP,
    ));
  }, [drift, quarter, rest, settle, onSettled]);

  const measured = size !== null;
  useEffect(() => {
    if (!done || !measured) return;
    const finish = (finished?: boolean) => {
      "worklet";
      if (finished) scheduleOnRN(setGone, true);
    };
    if (reduceMotion) {
      visible.set(withTiming(
        0,
        { duration: 700, easing: Easing.inOut(Easing.sin), reduceMotion: KEEP },
        finish,
      ));
      return;
    }
    zooming.set(true);
    lensClosed.set(withTiming(0, { duration: 500 }));
    zoom.set(withDelay(250, withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }, finish)));
  }, [done, measured, reduceMotion, zoom, zooming, lensClosed, visible]);

  const cover = useAnimatedStyle(() => ({ opacity: visible.value }));
  const backdrop = useAnimatedStyle(() => ({ opacity: lensClosed.value }));
  const logo = useAnimatedStyle(() => ({ opacity: zooming.value ? 0 : 1 }));
  const lens = useAnimatedStyle(() => ({ opacity: zooming.value ? 1 : 0 }));
  const red = useAnimatedStyle(() => ({ transform: [{ translateX: -split * drift.value }] }));
  const cyan = useAnimatedStyle(() => ({
    // Eases in from nothing, so no cyan edge shows around the still logo.
    opacity: Math.min(1, Math.abs(drift.value) * 2),
    transform: [{ translateX: split * drift.value }],
  }));

  if (gone) return null;
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, cover]}
      // The app underneath is usable as soon as it is there.
      pointerEvents={done ? "none" : "auto"}
      onLayout={({ nativeEvent: { layout } }) => {
        setSize({ width: layout.width, height: layout.height });
        // Held in app/_layout.tsx until this screen, which looks the same, is up.
        SplashScreen.hide();
      }}
      accessible={!done}
      accessibilityRole="progressbar"
      accessibilityLabel={t("errors.openingCinq")}
    >
      {done ? null : <StatusBar style="light" />}
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdrop]} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, logo]}>
        <View>
          <Animated.View style={[StyleSheet.absoluteFill, cyan]}>
            <Glasses width={SPLASH.logoWidth} color={CYAN} />
          </Animated.View>
          <Animated.View style={red}>
            <Glasses width={SPLASH.logoWidth} color={SPLASH.logo} />
          </Animated.View>
        </View>
      </Animated.View>
      {size && !reduceMotion ? (
        <Animated.View style={[StyleSheet.absoluteFill, lens]}>
          <LensZoom size={size} zoom={zoom} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: SPLASH.background },
  center: { alignItems: "center", justifyContent: "center" },
});

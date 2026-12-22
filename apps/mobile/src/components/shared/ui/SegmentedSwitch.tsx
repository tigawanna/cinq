import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: AppIconName;
}

interface SegmentedSwitchProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** `large` for the Movies/Shows switch, `medium` inside settings cards. */
  size?: "large" | "medium";
  style?: StyleProp<ViewStyle>;
}

const SIZES = {
  large: { height: 48, inset: 4, font: 16, icon: 20 },
  medium: { height: 40, inset: 3, font: 14, icon: 18 },
} as const;

const SPRING = { damping: 19, stiffness: 240, mass: 0.8 } as const;

/**
 * A track with a filled pill that springs to the selected option. Labels and
 * icons cross-fade between the "on" and "off" colours as the pill passes over
 * them, so the active side is obvious at a glance. Respects reduce motion.
 */
export function SegmentedSwitch<T extends string>({
  options,
  value,
  onChange,
  size = "large",
  style,
}: SegmentedSwitchProps<T>) {
  const { colors } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const dims = SIZES[size];
  const [trackWidth, setTrackWidth] = useState(0);
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const position = useSharedValue(index);

  useEffect(() => {
    position.value = reduceMotion ? index : withSpring(index, SPRING);
  }, [index, position, reduceMotion]);

  const segmentWidth = trackWidth > 0 ? (trackWidth - dims.inset * 2) / options.length : 0;

  const indicatorStyle = useAnimatedStyle(() => ({
    width: segmentWidth,
    transform: [{ translateX: position.value * segmentWidth }],
  }));

  return (
    <View
      accessibilityRole="tablist"
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      style={[
        styles.track,
        { height: dims.height, borderRadius: dims.height / 2, padding: dims.inset, backgroundColor: colors.surfaceContainerHigh },
        style,
      ]}
    >
      {segmentWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            {
              top: dims.inset,
              left: dims.inset,
              bottom: dims.inset,
              borderRadius: (dims.height - dims.inset * 2) / 2,
              backgroundColor: colors.primary,
            },
            indicatorStyle,
          ]}
        />
      ) : null}
      {options.map((option, i) => (
        <Pressable
          key={option.value}
          accessibilityRole="tab"
          accessibilityState={{ selected: i === index }}
          accessibilityLabel={option.label}
          onPress={() => {
            if (i === index) return;
            void Haptics.selectionAsync();
            onChange(option.value);
          }}
          style={styles.segment}
        >
          <SegmentContent
            option={option}
            index={i}
            position={position}
            onColor={colors.onPrimary}
            offColor={colors.onSurfaceVariant}
            fontSize={dims.font}
            iconSize={dims.icon}
          />
        </Pressable>
      ))}
    </View>
  );
}

function SegmentContent<T extends string>({
  option,
  index,
  position,
  onColor,
  offColor,
  fontSize,
  iconSize,
}: {
  option: SegmentOption<T>;
  index: number;
  position: SharedValue<number>;
  onColor: string;
  offColor: string;
  fontSize: number;
  iconSize: number;
}) {
  // 1 when the pill sits on this segment, 0 a full segment away.
  const labelStyle = useAnimatedStyle(() => {
    const t = interpolate(Math.abs(position.value - index), [0, 1], [1, 0], "clamp");
    return { color: interpolateColor(t, [0, 1], [offColor, onColor]) };
  });
  const onIconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(position.value - index), [0, 1], [1, 0], "clamp"),
  }));

  return (
    <View style={styles.content}>
      {option.icon ? (
        <View style={{ width: iconSize, height: iconSize }}>
          <View style={StyleSheet.absoluteFill}>
            <AppIcon name={option.icon} size={iconSize} color={offColor} />
          </View>
          <Animated.View style={[StyleSheet.absoluteFill, onIconStyle]}>
            <AppIcon name={option.icon} size={iconSize} color={onColor} />
          </Animated.View>
        </View>
      ) : null}
      <Animated.Text numberOfLines={1} style={[styles.label, { fontSize }, labelStyle]}>
        {option.label}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", alignItems: "stretch" },
  indicator: { position: "absolute" },
  segment: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8 },
  label: { fontWeight: "700", letterSpacing: 0.1 },
});

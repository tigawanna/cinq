import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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

export interface ExpandingOption<T extends string> {
  value: T;
  label: string;
  icon: AppIconName;
}

const HEIGHT = 48;
const INSET = 4;
const ICON = 20;
const LABEL_GAP = 6;
/** Wide enough for a thumb with only the icon in it. */
const CLOSED_WIDTH = 48;
const SPRING = { damping: 19, stiffness: 240, mass: 0.8, overshootClamping: true } as const;

/**
 * Tabs where only the chosen one shows its name; the others shrink to their icon. For when
 * every name side by side would not fit. Respects reduce motion.
 */
export function ExpandingSwitch<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly ExpandingOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.track, { backgroundColor: colors.surfaceContainerHigh }]}>
      {options.map((option) => (
        <Segment
          key={option.value}
          option={option}
          isOn={option.value === value}
          onPress={() => {
            if (option.value === value) return;
            void Haptics.selectionAsync();
            onChange(option.value);
          }}
        />
      ))}
    </View>
  );
}

function Segment<T extends string>({
  option,
  isOn,
  onPress,
}: {
  option: ExpandingOption<T>;
  isOn: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const reduceMotion = useReducedMotion();
  // 0 is only the icon, 1 is open.
  const openness = useSharedValue(isOn ? 1 : 0);
  // The name's own width, measured below.
  const [labelWidth, setLabelWidth] = useState(0);

  useEffect(() => {
    const target = isOn ? 1 : 0;
    openness.value = reduceMotion ? target : withSpring(target, SPRING);
  }, [isOn, openness, reduceMotion]);

  const segmentStyle = useAnimatedStyle(() => ({
    width: CLOSED_WIDTH + openness.value * (labelWidth + LABEL_GAP),
  }));
  const pillStyle = useAnimatedStyle(() => ({ opacity: openness.value }));
  const labelStyle = useAnimatedStyle(() => ({
    // Late, so the name never shows outside the pill.
    opacity: interpolate(openness.value, [0.4, 1], [0, 1], "clamp"),
    color: interpolateColor(openness.value, [0, 1], [colors.onSurfaceVariant, colors.onPrimary]),
  }));

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: isOn }}
      accessibilityLabel={option.label}
      onPress={onPress}
    >
      <Animated.View style={[styles.segment, segmentStyle]}>
        <Animated.View style={[styles.pill, { backgroundColor: colors.primary }, pillStyle]} />
        <SegmentIcon name={option.icon} openness={openness} />
        <Animated.Text
          numberOfLines={1}
          importantForAccessibility="no"
          style={[styles.label, { width: labelWidth }, labelStyle]}
        >
          {option.label}
        </Animated.Text>
      </Animated.View>
      <View pointerEvents="none" style={styles.measure} importantForAccessibility="no-hide-descendants">
        <Text style={styles.labelText} onLayout={(event) => setLabelWidth(Math.ceil(event.nativeEvent.layout.width) + 1)}>
          {option.label}
        </Text>
      </View>
    </Pressable>
  );
}

/** The font icon can't animate its colour, so two of them cross-fade. */
function SegmentIcon({ name, openness }: { name: AppIconName; openness: SharedValue<number> }) {
  const { colors } = useAppTheme();
  const onStyle = useAnimatedStyle(() => ({ opacity: openness.value }));
  const offStyle = useAnimatedStyle(() => ({ opacity: 1 - openness.value }));
  return (
    <View style={styles.icon}>
      <Animated.View style={[StyleSheet.absoluteFill, offStyle]}>
        <AppIcon name={name} size={ICON} color={colors.onSurfaceVariant} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, onStyle]}>
        <AppIcon name={name} size={ICON} color={colors.onPrimary} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", height: HEIGHT, padding: INSET, borderRadius: HEIGHT / 2 },
  segment: {
    height: HEIGHT - INSET * 2,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
    borderRadius: (HEIGHT - INSET * 2) / 2,
  },
  pill: { ...StyleSheet.absoluteFill, borderRadius: (HEIGHT - INSET * 2) / 2 },
  icon: { width: ICON, height: ICON, marginLeft: (CLOSED_WIDTH - ICON) / 2, marginRight: LABEL_GAP },
  label: { fontSize: 16, fontWeight: "700", letterSpacing: 0.1 },
  labelText: { fontSize: 16, fontWeight: "700", letterSpacing: 0.1 },
  // Laid out for its width only.
  measure: { position: "absolute", opacity: 0, width: 200, flexDirection: "row" },
});

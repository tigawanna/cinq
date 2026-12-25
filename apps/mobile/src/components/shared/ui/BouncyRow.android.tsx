import { GestureDetector, GestureHandlerRootView, useNativeGesture, usePanGesture, useSimultaneousGestures } from "react-native-gesture-handler";
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import type { BouncyRowProps } from "./bouncy-row-props";

const SPRING = { damping: 19, stiffness: 240, mass: 0.8 } as const;
/** How hard a flick can hit the end, in points per second. */
const MAX_SPEED = 1500;

/** How far the row moves when the finger goes on past the end: less and less. */
function resist(distance: number, width: number) {
  "worklet";
  return (distance * 0.55 * width) / (Math.abs(distance) * 0.55 + width);
}

/**
 * A row that scrolls sideways and gives a little at both ends. Android only stretches what is
 * there. This moves the whole row away from the edge and lets it spring back, so that the empty
 * space shows that there is nothing more.
 */
export function BouncyRow({ children, style, contentContainerStyle }: BouncyRowProps) {
  const width = useSharedValue(0);
  const contentWidth = useSharedValue(0);
  const scrolled = useSharedValue(0);
  const isDragging = useSharedValue(false);
  /** How far the finger went past the end, and how far the row moved for it. */
  const past = useSharedValue(0);
  const shift = useSharedValue(0);

  const native = useNativeGesture({});
  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-12, 12],
    onUpdate: ({ changeX }) => {
      const end = contentWidth.value - width.value;
      // Everything fits, so there is nothing to scroll.
      if (end <= 0) return;
      const isPulling =
        past.value !== 0 || (changeX > 0 && scrolled.value <= 0) || (changeX < 0 && scrolled.value >= end - 1);
      if (!isPulling) return;
      const next = past.value + changeX;
      // Back at the end: from here the row scrolls again.
      past.value = past.value * next < 0 ? 0 : next;
      shift.value = resist(past.value, width.value);
    },
    onFinalize: () => {
      past.value = 0;
      if (shift.value !== 0) shift.value = withSpring(0, SPRING);
    },
  });
  const gesture = useSimultaneousGestures(pan, native);

  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: () => {
      isDragging.value = true;
    },
    onEndDrag: () => {
      isDragging.value = false;
    },
    onScroll: ({ contentOffset, velocity }) => {
      const end = contentWidth.value - width.value;
      const wasInside = scrolled.value > 0 && scrolled.value < end - 1;
      scrolled.value = contentOffset.x;
      const isAtEnd = contentOffset.x <= 0 || contentOffset.x >= end - 1;
      if (isDragging.value || !wasInside || !isAtEnd) return;
      // A flick ran into the end. Android gives its speed per millisecond.
      const speed = (velocity?.x ?? 0) * 1000;
      shift.value = withSpring(0, { ...SPRING, velocity: -Math.max(-MAX_SPEED, Math.min(MAX_SPEED, speed)) });
    },
  });
  const shifted = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value }] }));

  return (
    <GestureHandlerRootView style={style}>
      <GestureDetector gesture={gesture}>
        <Animated.ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          overScrollMode="never"
          onScroll={onScroll}
          scrollEventThrottle={16}
          onLayout={({ nativeEvent }) => {
            width.value = nativeEvent.layout.width;
          }}
          onContentSizeChange={(size) => {
            contentWidth.value = size;
          }}
        >
          <Animated.View style={[contentContainerStyle, shifted]}>{children}</Animated.View>
        </Animated.ScrollView>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

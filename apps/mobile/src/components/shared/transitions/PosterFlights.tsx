import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import Animated, { interpolate, useAnimatedStyle } from "react-native-reanimated";
import { onCopyDisplayed, usePosterFlights, type Flight } from "./poster-flight";

const RADIUS = 16;

function FlyingPoster({ flight }: { flight: Flight }) {
  const { base, card, slot, progress, copyOpacity } = flight;
  const { width: baseWidth } = base;

  const style = useAnimatedStyle(() => {
    const between = (from: number, to: number) => interpolate(progress.value, [0, 1], [from, to]);
    const scale = between(card.value.width, slot.value.width) / baseWidth;
    return {
      opacity: copyOpacity.value,
      borderRadius: RADIUS / scale,
      transform: [
        { translateX: between(card.value.x, slot.value.x) },
        { translateY: between(card.value.y, slot.value.y) },
        { scale },
      ],
    };
  });

  return (
    <Animated.View style={[styles.poster, base, style]}>
      <Image
        source={{ uri: flight.uri }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        priority="high"
        onDisplay={() => onCopyDisplayed(flight.id)}
      />
    </Animated.View>
  );
}

/** Draws the posters that are between a card and a detail screen. Goes above the navigator. */
export function PosterFlights() {
  const flights = usePosterFlights((s) => s.flights);
  if (flights.length === 0) return null;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {flights.map((flight) => (
        <FlyingPoster key={flight.id} flight={flight} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  poster: { position: "absolute", left: 0, top: 0, overflow: "hidden", transformOrigin: "top left" },
});

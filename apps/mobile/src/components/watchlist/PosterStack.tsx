import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { getPosterUrl } from "@/types/unified-media";

const STEP = 16;

/** Up to three posters fanned out behind each other: the cover of a list. */
export function PosterStack({ posters }: { posters: (string | null)[] }) {
  const { colors } = useAppTheme();
  const tones = [colors.surfaceContainerHighest, colors.surfaceContainerHigh, colors.surfaceContainer];
  return (
    <View style={styles.stack}>
      {/* Drawn back to front. */}
      {[2, 1, 0].map((index) => {
        const uri = getPosterUrl(posters[index], "w154");
        return (
          <View
            key={index}
            style={[
              styles.poster,
              { left: index * STEP, backgroundColor: tones[index], borderColor: colors.surfaceContainerLow },
            ]}
          >
            {uri ? (
              <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
            ) : index === 0 ? (
              <AppIcon name="bookmark_border" size={22} color={colors.onSurfaceVariant} />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { width: 52 + STEP * 2, height: 78 },
  poster: {
    position: "absolute",
    width: 52,
    height: 78,
    borderRadius: 8,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});

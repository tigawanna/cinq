import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { getProfileUrl } from "@/types/unified-media";

/** Someone's round photo, or a figure if TMDB has none. */
export function PersonPhoto({ path, size }: { path: string | null; size: number }) {
  const { colors } = useAppTheme();
  const uri = getProfileUrl(path, "w185");
  return (
    <View
      style={[
        styles.photo,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceContainerHighest },
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          // Portraits are taller than the circle: keep the face, not the shoulders.
          contentPosition="top"
          transition={150}
          recyclingKey={uri}
          cachePolicy="memory-disk"
        />
      ) : (
        <AppIcon name="person" size={size / 2} color={colors.onSurfaceVariant} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
});

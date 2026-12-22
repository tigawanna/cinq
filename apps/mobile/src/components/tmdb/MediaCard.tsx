import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import type { ListOrientation } from "@/hooks/use-responsive-list-view";
import {
  formatRating,
  getDisplayTitle,
  getMediaTypeLabel,
  getPosterUrl,
  getReleaseYear,
  type MediaLike,
} from "@/types/unified-media";

interface MediaCardProps {
  item: MediaLike;
  width: number;
  orientation?: ListOrientation;
  /** Show the Movie/TV label (search results mix both). */
  showMediaType?: boolean;
}

export function useOpenTitle() {
  const router = useRouter();
  return (item: Pick<MediaLike, "id" | "media_type">) =>
    router.push({
      pathname: "/[type]/[id]",
      params: { type: item.media_type, id: String(item.id) },
    });
}

function PosterImage({ uri, style }: { uri: string | null; style: object }) {
  const { colors } = useAppTheme();
  return (
    <View style={[style, { backgroundColor: colors.surfaceContainerHighest, overflow: "hidden" }]}>
      {uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          recyclingKey={uri}
          cachePolicy="memory-disk"
        />
      ) : (
        <View style={styles.posterFallback}>
          <AppIcon name="movie" size={32} color={colors.onSurfaceVariant} />
        </View>
      )}
    </View>
  );
}

/** Poster card for the Discover grid/list and search results. RN + expo-image. */
export const MediaCard = memo(function MediaCard({
  item,
  width,
  orientation = "grid",
  showMediaType,
}: MediaCardProps) {
  const { colors } = useAppTheme();
  const openTitle = useOpenTitle();
  const title = getDisplayTitle(item);
  const year = getReleaseYear(item);
  const rating = formatRating(item.vote_average);
  const meta = [year, showMediaType ? getMediaTypeLabel(item.media_type) : undefined]
    .filter(Boolean)
    .join(" • ");

  if (orientation === "list") {
    return (
      <Pressable
        onPress={() => openTitle(item)}
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
        style={[styles.listCard, { width, backgroundColor: colors.surfaceContainerLow }]}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <PosterImage uri={getPosterUrl(item.poster_path, "w185")} style={styles.listPoster} />
        <View style={styles.listBody}>
          <Text numberOfLines={2} style={[styles.listTitle, { color: colors.onSurface }]}>
            {title}
          </Text>
          <View style={styles.metaRow}>
            {meta ? <Text style={[styles.meta, { color: colors.onSurfaceVariant }]}>{meta}</Text> : null}
            {rating ? (
              <View style={styles.rating}>
                <AppIcon name="star" size={14} color={colors.primary} />
                <Text style={[styles.meta, { color: colors.primary }]}>{rating}</Text>
              </View>
            ) : null}
          </View>
          {item.overview ? (
            <Text numberOfLines={3} style={[styles.overview, { color: colors.onSurfaceVariant }]}>
              {item.overview}
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={() => openTitle(item)}
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12), foreground: true }}
      style={[styles.gridCard, { width }]}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View>
        <PosterImage
          uri={getPosterUrl(item.poster_path, width > 180 ? "w500" : "w342")}
          style={[styles.gridPoster, { width, height: width * 1.5 }]}
        />
        {rating ? (
          <View style={[styles.ratingPill, { backgroundColor: withAlpha(colors.surfaceContainerHighest, 0.92) }]}>
            <AppIcon name="star" size={12} color={colors.primary} />
            <Text style={[styles.ratingPillText, { color: colors.onSurface }]}>{rating}</Text>
          </View>
        ) : null}
      </View>
      <Text numberOfLines={2} style={[styles.gridTitle, { color: colors.onSurface }]}>
        {title}
      </Text>
      {meta ? (
        <Text numberOfLines={1} style={[styles.meta, { color: colors.onSurfaceVariant }]}>
          {meta}
        </Text>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  gridCard: { gap: 4, borderRadius: 16, overflow: "hidden" },
  gridPoster: { borderRadius: 16 },
  gridTitle: { fontSize: 14, fontWeight: "600", marginTop: 4, lineHeight: 18 },
  ratingPill: {
    position: "absolute",
    top: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  ratingPillText: { fontSize: 12, fontWeight: "700" },
  posterFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
  listCard: {
    flexDirection: "row",
    gap: 14,
    padding: 10,
    borderRadius: 20,
    overflow: "hidden",
  },
  listPoster: { width: 84, height: 126, borderRadius: 12 },
  listBody: { flex: 1, gap: 6, paddingVertical: 2 },
  listTitle: { fontSize: 16, fontWeight: "600", lineHeight: 21 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  meta: { fontSize: 12.5 },
  rating: { flexDirection: "row", alignItems: "center", gap: 2 },
  overview: { fontSize: 13, lineHeight: 18 },
});

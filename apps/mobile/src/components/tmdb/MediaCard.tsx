import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { CARD_LINES, cardHeight, LIST_POSTER_HEIGHT } from "./card-height";
import { memo, useId, useRef, type Ref } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type HostInstance } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { launchPoster, measureView, usePosterFlights } from "@/components/shared/transitions/poster-flight";
import { BookmarkButton } from "@/components/watchlist/quick-add/BookmarkButton";
import { prefetchTitle } from "@/data-access-layer/tmdb/prefetch";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import type { ListOrientation } from "@/hooks/use-responsive-list-view";
import { formatDate, localToday } from "@/lib/calendar-date";
import {
  formatRating,
  getDisplayTitle,
  getMediaTypeLabel,
  getPosterUrl,
  getReleaseDate,
  getReleaseYear,
  type MediaLike,
} from "@/types/unified-media";

interface MediaCardProps {
  item: MediaLike;
  width: number;
  orientation?: ListOrientation;
  /** Show the Movie/TV label (search results mix both). */
  showMediaType?: boolean;
  /** What a tap does, if not opening its details. */
  onOpen?: () => void;
}

export function useOpenTitle() {
  const router = useRouter();
  return (item: Pick<MediaLike, "id" | "media_type">) =>
    router.push({
      pathname: "/[type]/[id]",
      params: { type: item.media_type, id: String(item.id) },
    });
}

/** Opens a title with its poster flying along. Put `posterRef` on the poster, and hide it while `isAway`. */
export function usePosterLink(item: Pick<MediaLike, "id" | "media_type">, posterUri: string | null) {
  const openTitle = useOpenTitle();
  const reduceMotion = useReducedMotion();
  const cardId = useId();
  const posterRef = useRef<HostInstance>(null);
  // Its copy is flying to, or resting in, the detail screen.
  const isAway = usePosterFlights((s) => s.hiddenCards.includes(cardId));
  const open = () => {
    if (posterUri && !reduceMotion) {
      launchPoster({
        titleKey: `${item.media_type}:${item.id}`,
        cardId,
        uri: posterUri,
        measureCard: () => measureView(posterRef.current),
      });
    }
    openTitle(item);
  };
  return { posterRef, isAway, open };
}

export function PosterImage({ uri, style, ref }: { uri: string | null; style: object; ref: Ref<HostInstance> }) {
  const { colors } = useAppTheme();
  return (
    <View
      ref={ref}
      collapsable={false}
      style={[style, { backgroundColor: colors.surfaceContainerHighest, overflow: "hidden" }]}
    >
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
  onOpen,
}: MediaCardProps) {
  const { colors } = useAppTheme();
  const { fontScale } = useWindowDimensions();
  const height = cardHeight(orientation, width, fontScale);
  const posterUri = getPosterUrl(
    item.poster_path,
    orientation === "list" ? "w185" : width > 180 ? "w500" : "w342",
  );
  const { posterRef, isAway: posterAway, open: openDetails } = usePosterLink(item, posterUri);
  const open = onOpen ?? openDetails;
  // A finger down is a good hint, and buys the time until it lifts.
  const prefetch = () => void prefetchTitle(item);
  const title = getDisplayTitle(item);
  // Not out yet: then the day matters, not only the year.
  const releaseDate = getReleaseDate(item);
  const today = localToday();
  const released = releaseDate && releaseDate > today ? formatDate(releaseDate, today) : getReleaseYear(item);
  const rating = formatRating(item.vote_average);
  const meta = [released, showMediaType ? getMediaTypeLabel(item.media_type) : undefined]
    .filter(Boolean)
    .join(" • ");

  if (orientation === "list") {
    return (
      <Pressable
        onPress={open}
        onPressIn={prefetch}
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
        style={[styles.listCard, { width, height, backgroundColor: colors.surfaceContainerLow }]}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <View style={posterAway && styles.away}>
          <PosterImage ref={posterRef} uri={posterUri} style={styles.listPoster} />
        </View>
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
        <BookmarkButton media={item} />
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={open}
      onPressIn={prefetch}
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12), foreground: true }}
      style={[styles.gridCard, { width, height }]}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={posterAway && styles.away}>
        <PosterImage
          ref={posterRef}
          uri={posterUri}
          style={[styles.gridPoster, { width, height: width * 1.5 }]}
        />
        {rating ? (
          <View style={[styles.ratingPill, { backgroundColor: withAlpha(colors.surfaceContainerHighest, 0.92) }]}>
            <AppIcon name="star" size={12} color={colors.primary} />
            <Text style={[styles.ratingPillText, { color: colors.onSurface }]}>{rating}</Text>
          </View>
        ) : null}
        <BookmarkButton media={item} style={styles.posterBookmark} />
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
  away: { opacity: 0 },
  gridCard: {
    gap: 4,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    // Small, or the corner cuts into the text below the poster.
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    overflow: "hidden",
  },
  gridPoster: { borderRadius: 16 },
  gridTitle: { fontSize: 14, fontWeight: "600", marginTop: 4, lineHeight: CARD_LINES.gridTitle },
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
  posterBookmark: { position: "absolute", top: 8, right: 8 },
  ratingPillText: { fontSize: 12, fontWeight: "700" },
  posterFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
  listCard: {
    flexDirection: "row",
    gap: 14,
    padding: 10,
    borderRadius: 20,
    overflow: "hidden",
  },
  listPoster: { width: 84, height: LIST_POSTER_HEIGHT, borderRadius: 12 },
  listBody: { flex: 1, gap: 6, paddingVertical: 2 },
  listTitle: { fontSize: 16, fontWeight: "600", lineHeight: CARD_LINES.listTitle },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  meta: { fontSize: 12.5, lineHeight: CARD_LINES.meta },
  rating: { flexDirection: "row", alignItems: "center", gap: 2 },
  overview: { fontSize: 13, lineHeight: CARD_LINES.overview },
});

import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { CARD_LINES, LIST_POSTER_HEIGHT } from "./card-height";
import { memo, useId, useLayoutEffect, useRef, type Ref } from "react";
import { Pressable, StyleSheet, Text, View, type HostInstance } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { launchPoster, measureView, usePosterFlights } from "@/components/shared/transitions/poster-flight";
import { BookmarkButton } from "@/components/watchlist/quick-add/BookmarkButton";
import { prefetchTitle } from "@/data-access-layer/tmdb/prefetch";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import type { ListOrientation, PosterSize } from "@/hooks/use-responsive-list-view";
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
  /** The image to load in a grid, see `useResponsiveListView`. */
  posterSize?: PosterSize;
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
  const titleKey = `${item.media_type}:${item.id}`;
  // A list can use the same card for another title meanwhile, and that has a poster of its own.
  const cardId = `${useId()}/${titleKey}`;
  const shownTitle = useRef(titleKey);
  useLayoutEffect(() => {
    shownTitle.current = titleKey;
  }, [titleKey]);
  const posterRef = useRef<HostInstance>(null);
  // Its copy is flying to, or resting in, the detail screen.
  const isAway = usePosterFlights((s) => s.hiddenCards.includes(cardId));
  const open = () => {
    if (posterUri && !reduceMotion) {
      launchPoster({
        titleKey,
        cardId,
        uri: posterUri,
        measureCard: () => (shownTitle.current === titleKey ? measureView(posterRef.current) : null),
      });
    }
    openTitle(item);
  };
  return { posterRef, isAway, open };
}

/** Posters that were on screen before. They fade in once, not again in another list or at another size. */
const shown = new Set<string>();

export function PosterImage({ uri, style, ref }: { uri: string | null; style: object; ref: Ref<HostInstance> }) {
  // `shown` changes without a render: look again at every one.
  "use no memo";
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
          transition={shown.has(uri) ? 0 : 150}
          onLoad={() => shown.add(uri)}
          // The file name: the same poster in another size replaces this one once it has loaded.
          recyclingKey={uri.slice(uri.lastIndexOf("/"))}
          cachePolicy="memory-disk"
          // Or it is decoded again, from grey, at every other size. The image is hardly larger than the card.
          allowDownscaling={false}
        />
      ) : (
        <View style={styles.posterFallback}>
          <AppIcon name="movie" size={32} color={colors.onSurfaceVariant} />
        </View>
      )}
    </View>
  );
}

/**
 * Poster card for the Discover grid/list and search results. RN + expo-image.
 *
 * It fills the view around it, which is `cardHeight` high, and doesn't look at the window. So turning or
 * unfolding the phone only moves the cards, where drawing all of them again took a slow tablet 0.2 seconds.
 */
export const MediaCard = memo(function MediaCard({
  item,
  posterSize = "w342",
  orientation = "grid",
  showMediaType,
  onOpen,
}: MediaCardProps) {
  const { colors } = useAppTheme();
  const posterUri = getPosterUrl(item.poster_path, orientation === "list" ? "w185" : posterSize);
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
        style={[styles.listCard, { backgroundColor: colors.surfaceContainerLow }]}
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
      style={styles.gridCard}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={posterAway && styles.away}>
        <PosterImage ref={posterRef} uri={posterUri} style={styles.gridPoster} />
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
    flex: 1,
    gap: 4,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    // Small, or the corner cuts into the text below the poster.
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    overflow: "hidden",
  },
  gridPoster: { width: "100%", aspectRatio: 2 / 3, borderRadius: 16 },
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
    flex: 1,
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

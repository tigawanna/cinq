import { useRef } from "react";
import { Pressable, StyleSheet, Text, View, type HostInstance } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { PosterImage } from "@/components/tmdb/MediaCard";
import { useSavedIn } from "@/data-access-layer/library/saved-titles";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";
import { formatRating, getDisplayTitle, getPosterUrl, getReleaseYear, type MediaLike } from "@/types/unified-media";

/** A search result that could be the line. A tap anywhere picks it. */
export function MatchRow({
  media,
  listId,
  canRemove,
  onPick,
}: {
  media: MediaLike;
  listId: string;
  /** Whether a tap on a title that is in the list takes it out. */
  canRemove: boolean;
  onPick: (media: MediaLike, isSaved: boolean) => void;
}) {
  const { colors } = useAppTheme();
  const posterRef = useRef<HostInstance>(null);
  const isSaved = useSavedIn(media.media_type, media.id).includes(listId);
  const title = getDisplayTitle(media);
  const year = getReleaseYear(media);
  const name = [title, year].filter(Boolean).join(" ");
  let label = t("paste.addTitle", { title: name });
  if (isSaved) {
    label = canRemove ? t("paste.removeTitle", { title: name }) : t("paste.alreadyInList", { title: name });
  }
  const rating = formatRating(media.vote_average);

  return (
    <Pressable
      onPress={() => onPick(media, isSaved)}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      style={[styles.row, { backgroundColor: colors.surfaceContainerLow }]}
    >
      <PosterImage ref={posterRef} uri={getPosterUrl(media.poster_path, "w185")} style={styles.poster} />
      <View style={styles.text}>
        <Text numberOfLines={2} style={[styles.title, { color: colors.onSurface }]}>
          {title}
        </Text>
        <View style={styles.facts}>
          <Text style={[styles.fact, { color: colors.onSurface }]}>{year ?? t("release.noDateYet")}</Text>
          {rating ? (
            <View style={styles.rating}>
              <AppIcon name="star" size={14} color={colors.primary} />
              <Text style={[styles.fact, { color: colors.primary }]}>{rating}</Text>
            </View>
          ) : null}
        </View>
        {media.overview ? (
          <Text numberOfLines={2} style={[styles.overview, { color: colors.onSurfaceVariant }]}>
            {media.overview}
          </Text>
        ) : null}
      </View>
      <View style={[styles.mark, { backgroundColor: isSaved ? colors.primary : colors.surfaceContainerHighest }]}>
        <AppIcon name={isSaved ? "check" : "add"} size={20} color={isSaved ? colors.onPrimary : colors.onSurface} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14, padding: 10, borderRadius: 20, overflow: "hidden" },
  poster: { width: 64, height: 96, borderRadius: 10 },
  text: { flex: 1, gap: 4 },
  title: { fontSize: 16, fontWeight: "600", lineHeight: 21 },
  facts: { flexDirection: "row", alignItems: "center", gap: 10 },
  fact: { fontSize: 13, fontWeight: "600" },
  rating: { flexDirection: "row", alignItems: "center", gap: 2 },
  overview: { fontSize: 13, lineHeight: 18 },
  mark: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});

import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { AppBar } from "@/components/shared/ui/AppBar";
import { Spinner } from "@/components/shared/ui/Spinner";
import { ErrorScreen } from "@/components/state-screens/ErrorScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { useIsInCollection, useToggleCollection } from "@/data-access-layer/collection/use-collection";
import { useRecommendations, useTitleDetails } from "@/data-access-layer/tmdb/live-queries";
import type { CastMember, MediaDetails, MediaType } from "@/data-access-layer/tmdb/types";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import {
  formatRating,
  formatRuntime,
  getBackdropUrl,
  getDisplayTitle,
  getPosterUrl,
  getProfileUrl,
  getReleaseYear,
} from "@/types/unified-media";
import { GenreChips } from "./GenreChips";
import { MediaCard } from "./MediaCard";

function runtimeOf(details: MediaDetails): string | undefined {
  if ("runtime" in details) return formatRuntime(details.runtime);
  if ("episode_run_time" in details) return formatRuntime(details.episode_run_time?.[0]);
  return undefined;
}

function seasonsOf(details: MediaDetails): string | undefined {
  if (!("number_of_seasons" in details) || !details.number_of_seasons) return undefined;
  return `${details.number_of_seasons} season${details.number_of_seasons === 1 ? "" : "s"}`;
}

function CastRow({ cast }: { cast: CastMember[] }) {
  const { colors } = useAppTheme();
  if (cast.length === 0) return null;
  return (
    <FlatList
      horizontal
      data={cast.slice(0, 20)}
      keyExtractor={(member) => String(member.id)}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.hList}
      renderItem={({ item }) => {
        const uri = getProfileUrl(item.profile_path, "w185");
        return (
          <View style={styles.castItem}>
            <View style={[styles.castPhoto, { backgroundColor: colors.surfaceContainerHighest }]}>
              {uri ? (
                <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
              ) : (
                <AppIcon name="account_circle" size={36} color={colors.onSurfaceVariant} />
              )}
            </View>
            <Text numberOfLines={2} style={[styles.castName, { color: colors.onSurface }]}>
              {item.name}
            </Text>
            {item.character ? (
              <Text numberOfLines={1} style={[styles.castRole, { color: colors.onSurfaceVariant }]}>
                {item.character}
              </Text>
            ) : null}
          </View>
        );
      }}
    />
  );
}

function Recommendations({ type, id }: { type: MediaType; id: number }) {
  const { colors } = useAppTheme();
  const { items, isLoading } = useRecommendations(type, id);
  if (isLoading && items.length === 0) {
    return (
      <View style={styles.recLoading}>
        <Spinner size="small" />
      </View>
    );
  }
  if (items.length === 0) {
    return (
      <Text style={[styles.muted, { color: colors.onSurfaceVariant }]}>No recommendations yet.</Text>
    );
  }
  return (
    <FlatList
      horizontal
      data={items}
      keyExtractor={(item) => item.key}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.hList}
      renderItem={({ item }) => <MediaCard item={item} width={124} />}
    />
  );
}

function SaveButton({ type, details }: { type: MediaType; details: MediaDetails }) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const saved = useIsInCollection(type, details.id);
  const { toggle, error, signedIn, available } = useToggleCollection();
  if (!available) return null;

  const onPress = () => {
    if (!signedIn) {
      router.push("/signin");
      return;
    }
    void toggle({ ...details, media_type: type });
  };

  return (
    <View style={styles.saveWrap}>
      <Pressable
        onPress={onPress}
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
        style={[
          styles.saveButton,
          saved
            ? { backgroundColor: colors.secondaryContainer }
            : { borderColor: colors.outline, borderWidth: 1 },
        ]}
        accessibilityRole="button"
        accessibilityState={{ selected: saved }}
        accessibilityLabel={saved ? "Remove from collection" : "Save to collection"}
      >
        <AppIcon
          name={saved ? "bookmark" : "bookmark_border"}
          size={20}
          color={saved ? colors.onSecondaryContainer : colors.primary}
        />
        <Text
          style={[styles.saveLabel, { color: saved ? colors.onSecondaryContainer : colors.primary }]}
        >
          {!signedIn ? "Sign in to save" : saved ? "In your collection" : "Save to collection"}
        </Text>
      </Pressable>
      {error ? (
        <Text style={[styles.saveError, { color: colors.error }]}>Couldn&apos;t update: {error.message}</Text>
      ) : null}
    </View>
  );
}

/** Detail screen for one movie or show: backdrop, poster, facts, genres, overview, cast, recommendations. */
export function MediaDetailScreen({ type, id }: { type: MediaType; id: number }) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { details, isLoading, isLoadingError, error, retry } = useTitleDetails(type, id);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

  if (!details) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.surface }]}>
        <AppBar title={type === "movie" ? "Movie" : "Show"} onBack={goBack} />
        {isLoading && !isLoadingError ? (
          <LoadingScreen />
        ) : (
          <ErrorScreen error={error} onRetry={() => void retry()} />
        )}
      </View>
    );
  }

  const title = getDisplayTitle(details);
  const backdrop = getBackdropUrl(details.backdrop_path, "w1280");
  const poster = getPosterUrl(details.poster_path, "w342");
  const rating = formatRating(details.vote_average);
  const facts = [getReleaseYear(details), runtimeOf(details), seasonsOf(details), details.status]
    .filter(Boolean)
    .join(" • ");

  return (
    <View style={[styles.flex, { backgroundColor: colors.surface }]}>
      <AppBar title={title} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.backdrop, { backgroundColor: colors.surfaceContainerHighest }]}>
          {backdrop ? (
            <Image source={{ uri: backdrop }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
          ) : null}
          <View style={[styles.backdropShade, { backgroundColor: withAlpha(colors.surface, 0.35) }]} />
        </View>

        <View style={styles.header}>
          <View style={[styles.poster, { backgroundColor: colors.surfaceContainerHighest }]}>
            {poster ? (
              <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <AppIcon name={type === "movie" ? "movie" : "tv"} size={40} color={colors.onSurfaceVariant} />
            )}
          </View>
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: colors.onSurface }]}>{title}</Text>
            {details.tagline ? (
              <Text style={[styles.tagline, { color: colors.onSurfaceVariant }]}>“{details.tagline}”</Text>
            ) : null}
            {facts ? <Text style={[styles.facts, { color: colors.onSurfaceVariant }]}>{facts}</Text> : null}
            {rating ? (
              <View style={[styles.ratingPill, { backgroundColor: colors.primaryContainer }]}>
                <AppIcon name="star" size={16} color={colors.onPrimaryContainer} />
                <Text style={[styles.ratingText, { color: colors.onPrimaryContainer }]}>{rating}</Text>
                <Text style={{ color: colors.onPrimaryContainer, opacity: 0.8, fontSize: 12 }}>
                  {(details.vote_count ?? 0).toLocaleString()} votes
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <SaveButton type={type} details={details} />

        <View style={styles.section}>
          <GenreChips genres={details.genres ?? []} />
        </View>

        {details.overview ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Overview</Text>
            <Text style={[styles.overview, { color: colors.onSurfaceVariant }]}>{details.overview}</Text>
          </View>
        ) : null}

        {details.credits?.cast?.length ? (
          <View style={styles.sectionFlush}>
            <Text style={[styles.sectionTitle, styles.padded, { color: colors.onSurface }]}>Cast</Text>
            <CastRow cast={details.credits.cast} />
          </View>
        ) : null}

        <View style={styles.sectionFlush}>
          <Text style={[styles.sectionTitle, styles.padded, { color: colors.onSurface }]}>
            More like this
          </Text>
          <Recommendations type={type} id={id} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: 48 },
  backdrop: { width: "100%", aspectRatio: 16 / 9 },
  backdropShade: { position: "absolute", left: 0, right: 0, bottom: 0, top: "60%" },
  header: { flexDirection: "row", gap: 16, paddingHorizontal: 16, marginTop: -56 },
  poster: {
    width: 116,
    height: 174,
    borderRadius: 16,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: { flex: 1, justifyContent: "flex-end", gap: 6, paddingTop: 64 },
  title: { fontSize: 22, fontWeight: "700", lineHeight: 28 },
  tagline: { fontSize: 13, fontStyle: "italic" },
  facts: { fontSize: 13 },
  ratingPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  ratingText: { fontSize: 15, fontWeight: "700" },
  saveWrap: { paddingHorizontal: 16, marginTop: 20, gap: 6 },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 24,
    overflow: "hidden",
  },
  saveLabel: { fontSize: 15, fontWeight: "600" },
  saveError: { fontSize: 13, textAlign: "center" },
  section: { paddingHorizontal: 16, marginTop: 20, gap: 8 },
  sectionFlush: { marginTop: 24, gap: 10 },
  padded: { paddingHorizontal: 16 },
  sectionTitle: { fontSize: 18, fontWeight: "600" },
  overview: { fontSize: 15, lineHeight: 22 },
  muted: { fontSize: 14, paddingHorizontal: 16 },
  hList: { paddingHorizontal: 16, gap: 12 },
  recLoading: { paddingVertical: 24, alignItems: "center" },
  castItem: { width: 92, gap: 4 },
  castPhoto: {
    width: 92,
    height: 92,
    borderRadius: 46,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  castName: { fontSize: 13, fontWeight: "600" },
  castRole: { fontSize: 12 },
});

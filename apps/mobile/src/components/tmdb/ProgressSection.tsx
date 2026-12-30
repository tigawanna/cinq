import type { Episode, MediaDetails, MediaType } from "@cinq/tmdb";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ProgressBar } from "@/components/progress/ProgressBar";
import { countEpisodes, episodeName, episodeRange, movieText, showText } from "@/components/progress/release-text";
import { TickButton } from "@/components/progress/TickButton";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { SeasonProgress } from "@/data-access-layer/library/progress/progress-rows";
import {
  setEpisodeWatchedMutation,
  setMovieWatchedMutation,
  useMovie,
  useSaveOpenedTitle,
  useShow,
} from "@/data-access-layer/library/progress/queries";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { useToday } from "@/hooks/use-today";
import { formatDate, formatDay } from "@/lib/calendar-date";
import { useRegion } from "@/data-access-layer/library/settings/queries";
import { t } from "@/locales/text";

/**
 * Where you are in this title and what is coming. Reads what is on this phone, so for
 * a saved title it also works without a connection.
 */
export function ProgressSection({
  type,
  id,
  details,
}: {
  type: MediaType;
  id: number;
  details: MediaDetails | undefined;
}) {
  useSaveOpenedTitle(details);
  if (type === "movie") return <MovieRelease id={id} />;
  const next = details?.media_type === "tv" ? details.next_episode_to_air : undefined;
  return <Show id={id} next={next ?? null} />;
}

function MovieRelease({ id }: { id: number }) {
  const { colors } = useAppTheme();
  const today = useToday();
  const region = useRegion();
  const db = useLibraryDb();
  const movie = useMovie(id);
  const { mutate: setWatched } = useMutation(setMovieWatchedMutation(db));
  if (!movie) return null;

  const { main } = movieText(movie, today, region);
  const isWatched = movie.is_watched;
  const dates = [
    { label: t("progress.theatres"), date: movie.theatrical_date, country: movie.theatrical_country },
    { label: t("progress.digital"), date: movie.digital_date, country: movie.digital_country },
  ];
  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceContainerLow }]}>
      <View style={styles.cardRow}>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: colors.onSurface }]}>{isWatched ? t("common.watched") : main}</Text>
          {dates.map(({ label, date, country }) => (
            <Text key={label} style={[styles.detail, { color: colors.onSurfaceVariant }]}>
              {label}: {date ? formatDate(date, today) : t("release.noDateYetInline")}
              {country && country !== region ? ` ${t("release.countryDate", { country })}` : ""}
            </Text>
          ))}
        </View>
        <TickButton
          isOn={isWatched}
          label={t("common.watched")}
          onPress={() => setWatched({ id, watched: !isWatched })}
        />
      </View>
    </View>
  );
}

function Show({ id, next }: { id: number; next: Episode | null }) {
  const { colors } = useAppTheme();
  const { progress, seasons } = useShow(id);
  if (!progress || seasons.length === 0) return null;
  return (
    <>
      <NextEpisode id={id} next={next} />
      <View style={styles.section}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.onSurface }]}>
          {t("progress.seasons")}
        </Text>
        <View style={[styles.seasons, { backgroundColor: colors.surfaceContainerLow }]}>
          {seasons.map((season) => (
            <SeasonRow key={season.season} showId={id} season={season} />
          ))}
        </View>
      </View>
    </>
  );
}

/** Where you are in a show, with a tick for the next episode. `next` is what TMDB says, for a show that isn't saved. */
export function NextEpisode({ id, next }: { id: number; next: Episode | null }) {
  const { colors } = useAppTheme();
  const today = useToday();
  const db = useLibraryDb();
  const { progress } = useShow(id);
  const { mutate: setWatched } = useMutation(setEpisodeWatchedMutation(db));
  if (!progress) return null;

  // Not saved: its episodes aren't on this phone, but TMDB names the next one.
  if (progress.state === "loading") {
    if (!next?.air_date) return null;
    const name = episodeName(next.name);
    return (
      <View style={[styles.card, { backgroundColor: colors.surfaceContainerLow }]}>
        <Text style={[styles.detail, { color: colors.onSurfaceVariant }]}>{t("progress.nextEpisode")}</Text>
        <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
          {episodeRange(next.season_number, next.episode_number)}
          {name ? ` · ${name}` : ""}
        </Text>
        <Text style={[styles.detail, { color: colors.onSurfaceVariant }]}>{formatDay(next.air_date, today)}</Text>
      </View>
    );
  }

  const { season, episode, aired, watched, state } = progress;
  const { main, detail } = showText(progress, today);
  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceContainerLow }]}>
      <View style={styles.cardRow}>
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: colors.onSurface }]}>{main}</Text>
          <Text style={[styles.detail, { color: colors.onSurfaceVariant }]}>{detail}</Text>
        </View>
        {state === "ready" && season !== null && episode !== null ? (
          <TickButton
            isOn={false}
            label={t("progress.markWatched", { episode: episodeRange(season, episode) })}
            onPress={() => setWatched({ showId: id, season, episode, watched: true })}
          />
        ) : null}
      </View>
      {aired > 0 ? (
        <>
          <ProgressBar value={watched} total={aired} />
          <Text style={[styles.detail, { color: colors.onSurfaceVariant }]}>
            {t("progress.watchedOf", { watched, episodes: countEpisodes(aired) })}
          </Text>
        </>
      ) : null}
    </View>
  );
}

function SeasonRow({ showId, season }: { showId: number; season: SeasonProgress }) {
  const { colors } = useAppTheme();
  const today = useToday();
  const router = useRouter();
  const isAllWatched = season.watched > 0 && season.watched >= season.episode_count;

  let detail = countEpisodes(season.episode_count);
  if (season.watched > 0) detail = t("progress.watchedOf", { watched: season.watched, episodes: detail });
  else if (season.air_date) {
    const date = formatDate(season.air_date, today);
    detail = `${detail} · ${season.air_date > today ? t("progress.fromDate", { date }) : date}`;
  }
  return (
    <Pressable
      onPress={() =>
        router.push({
          pathname: "/season/[showId]/[season]",
          params: { showId: String(showId), season: String(season.season) },
        })
      }
      accessibilityRole="button"
      accessibilityLabel={`${season.name}, ${detail}`}
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      style={styles.season}
    >
      <View style={styles.cardText}>
        <Text style={[styles.seasonName, { color: colors.onSurface }]}>{season.name}</Text>
        <Text style={[styles.detail, { color: colors.onSurfaceVariant }]}>{detail}</Text>
      </View>
      {isAllWatched ? <AppIcon name="check" size={20} color={colors.primary} /> : null}
      <AppIcon name="chevron_right" size={24} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 16, padding: 16, borderRadius: 20, gap: 8 },
  cardRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  cardText: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 16, fontWeight: "700", lineHeight: 21 },
  detail: { fontSize: 13.5, lineHeight: 18 },
  section: { paddingHorizontal: 16, marginTop: 20, gap: 10 },
  sectionTitle: { fontSize: 18, fontWeight: "600" },
  seasons: { borderRadius: 20, overflow: "hidden" },
  season: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  seasonName: { fontSize: 15, fontWeight: "600" },
});

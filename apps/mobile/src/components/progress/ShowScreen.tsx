import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, SectionList, StyleSheet, Text, View } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { AppDialog } from "@/components/shared/ui/AppDialog";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { Spinner } from "@/components/shared/ui/Spinner";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { useOpenTitle } from "@/components/tmdb/MediaCard";
import { NextEpisode } from "@/components/tmdb/ProgressSection";
import {
  loadSeasonMutation,
  setSeasonWatchedMutation,
  useShow,
  useShowEpisodes,
} from "@/data-access-layer/library/progress/queries";
import type { SeasonProgress } from "@/data-access-layer/library/progress/progress-rows";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth, useWindowSize } from "@/hooks/use-window-size";
import { useToday } from "@/hooks/use-today";
import { formatDate } from "@/lib/calendar-date";
import { t } from "@/locales/text";
import { EpisodeRow } from "./EpisodeRow";
import { countEpisodes } from "./release-text";
import { seasonSections } from "./season-sections";
import { TickButton } from "./TickButton";
import { useCatalogueRefresh } from "./use-catalogue-refresh";
import { useEpisodeTicks } from "./use-episode-ticks";

const NONE: ReadonlySet<number> = new Set();

/**
 * A show from one of your lists: its seasons, each opening to its episodes. On an unfolded phone or a
 * tablet the episodes of one season are next to the seasons instead.
 */
export function ShowScreen({ id, title }: { id: number; title: string }) {
  const { colors } = useAppTheme();
  const { top, bottom } = useSafeAreaInsets();
  const router = useRouter();
  const openTitle = useOpenTitle();
  const today = useToday();
  const db = useLibraryDb();
  const { progress, seasons } = useShow(id);
  const episodes = useShowEpisodes(id);
  const { mutate: setSeasonWatched } = useMutation(setSeasonWatchedMutation(db));
  const { tick, question, couldNotLoadEarlier } = useEpisodeTicks(id);
  const { refreshControl } = useCatalogueRefresh();
  const [clearing, setClearing] = useState<SeasonProgress | null>(null);

  // Until someone opens or closes one, the season you are in is open. It stays the one you started
  // with, so ticking the last episode doesn't fold the list under your finger.
  const [startSeason, setStartSeason] = useState(progress?.season ?? null);
  if (startSeason === null && progress?.season != null) setStartSeason(progress.season);
  const [chosen, setChosen] = useState<ReadonlySet<number> | null>(null);
  const open = useMemo(() => chosen ?? new Set(startSeason === null ? [] : [startSeason]), [chosen, startSeason]);
  const { isTwoPane } = useWindowSize();
  /** The season next to the others. The same one is open after folding the phone. */
  const [picked, setPicked] = useState<number | null>(null);
  const pickedSeason =
    seasons.find(({ season }) => season === (picked ?? startSeason)) ?? (isTwoPane ? seasons[0] : undefined);
  const sections = useMemo(
    () => seasonSections(seasons, episodes, isTwoPane ? NONE : open),
    [seasons, episodes, isTwoPane, open],
  );

  const toggle = (season: number) => {
    const next = new Set(open);
    if (!isTwoPane && next.delete(season)) return setChosen(next);
    setChosen(next.add(season));
    setPicked(season);
  };
  const areAllOpen = seasons.length > 0 && open.size === seasons.length;

  const tickSeason = (season: SeasonProgress, isDone: boolean) => {
    // Clearing a season can't be undone with one tap, so ask.
    if (isDone) setClearing(season);
    else setSeasonWatched({ showId: id, season: season.season, today, watched: true });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <View style={[styles.topBar, { paddingTop: top }]}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
          style={styles.topBarButton}
        >
          <AppIcon name="arrow_back" size={24} color={colors.onSurface} />
        </Pressable>
        <Text numberOfLines={1} accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>
          {progress?.title ?? title}
        </Text>
        <ActionButton label={t("progress.details")} variant="text" onPress={() => openTitle({ id, media_type: "tv" })} />
      </View>

      <View style={styles.panes}>
        <View style={styles.pane}>
          <SectionList
            sections={sections}
            keyExtractor={(row) => row.key}
            renderItem={({ item }) => <EpisodeRow row={item} today={today} onTick={tick} />}
            renderSectionHeader={({ section }) => (
              <SeasonHeader
                season={section.season}
                isOpen={section.isOpen}
                isPicked={isTwoPane ? section.season === pickedSeason : undefined}
                today={today}
                onToggle={() => toggle(section.season.season)}
                onTick={(isDone) => tickSeason(section.season, isDone)}
              />
            )}
            renderSectionFooter={({ section }) =>
              section.isOpen && section.data.length === 0 ? <NoEpisodes showId={id} season={section.season} /> : null
            }
            // The season's name stays in view while you scroll through its episodes.
            stickySectionHeadersEnabled
            initialNumToRender={16}
            contentContainerStyle={[contentWidth.rows, { flexGrow: 1, paddingBottom: bottom + 24 }]}
            refreshControl={refreshControl}
            ListHeaderComponent={
              seasons.length > 0 ? (
                <View style={styles.header}>
                  <NextEpisode id={id} next={null} />
                  {couldNotLoadEarlier ? (
                    <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.error }]}>
                      {t("progress.couldntLoadEarlier")}
                    </Text>
                  ) : null}
                  {seasons.length > 1 && !isTwoPane ? (
                    <View style={styles.openAll}>
                      <ActionButton
                        label={areAllOpen ? t("progress.closeAll") : t("progress.openAll")}
                        variant="text"
                        onPress={() => setChosen(new Set(areAllOpen ? [] : seasons.map((season) => season.season)))}
                      />
                    </View>
                  ) : null}
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <EmptyScreen
                icon="tv"
                title={t("progress.noSeasonsYet")}
                message={t("progress.noSeasonsHint")}
              />
            }
          />
        </View>
        {isTwoPane && pickedSeason ? (
          <FlatList
            // Another season starts at its top.
            key={pickedSeason.season}
            style={styles.pane}
            data={episodes.filter((episode) => episode.season === pickedSeason.season)}
            keyExtractor={(row) => row.key}
            renderItem={({ item }) => <EpisodeRow row={item} today={today} onTick={tick} />}
            initialNumToRender={16}
            contentContainerStyle={{ paddingBottom: bottom + 24 }}
            ListHeaderComponent={
              <Text accessibilityRole="header" style={[styles.pickedName, { color: colors.onSurface }]}>
                {pickedSeason.name}
              </Text>
            }
            ListEmptyComponent={<NoEpisodes showId={id} season={pickedSeason} />}
          />
        ) : null}
      </View>

      {question}
      {clearing ? (
        <Portal>
          <AppDialog visible onDismiss={() => setClearing(null)} style={{ backgroundColor: colors.surfaceContainerHigh }}>
            <Dialog.Title>{t("progress.clearSeason", { season: clearing.name })}</Dialog.Title>
            <Dialog.Content>
              <Text style={[styles.dialogText, { color: colors.onSurfaceVariant }]}>
                {t("progress.clearSeasonHint")}
              </Text>
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setClearing(null)}>{t("common.cancel")}</Button>
              <Button
                onPress={() => {
                  setSeasonWatched({ showId: id, season: clearing.season, today, watched: false });
                  setClearing(null);
                }}
              >
                {t("progress.clear")}
              </Button>
            </Dialog.Actions>
          </AppDialog>
        </Portal>
      ) : null}
    </View>
  );
}

function SeasonHeader({
  season,
  isOpen,
  isPicked,
  today,
  onToggle,
  onTick,
}: {
  season: SeasonProgress;
  isOpen: boolean;
  /** Whether its episodes are next to it. Undefined when they open below it. */
  isPicked: boolean | undefined;
  today: string;
  onToggle: () => void;
  onTick: (isDone: boolean) => void;
}) {
  const { colors } = useAppTheme();
  const isDone = season.aired > 0 && season.watched >= season.aired;
  let detail = season.episode_count > 0 ? countEpisodes(season.episode_count) : t("progress.noEpisodesYet");
  if (season.watched > 0) detail = t("progress.watchedOf", { watched: season.watched, episodes: detail });
  else if (season.air_date) {
    const date = formatDate(season.air_date, today);
    detail = `${detail} · ${season.air_date > today ? t("progress.fromDate", { date }) : date}`;
  }
  return (
    // Solid, because it sticks on top of the episodes.
    <View style={[styles.season, { backgroundColor: colors.surface }]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={isPicked === undefined ? { expanded: isOpen } : { selected: isPicked }}
        accessibilityLabel={`${season.name}, ${detail}`}
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
        style={[styles.seasonButton, { backgroundColor: isPicked ? colors.secondaryContainer : colors.surfaceContainerLow }]}
      >
        <AppIcon
          name={isPicked !== undefined ? "chevron_right" : isOpen ? "expand_less" : "expand_more"}
          size={24}
          color={colors.onSurfaceVariant}
        />
        <View style={styles.seasonText}>
          <Text numberOfLines={1} style={[styles.seasonName, { color: colors.onSurface }]}>
            {season.name}
          </Text>
          <Text numberOfLines={1} style={[styles.detail, { color: colors.onSurfaceVariant }]}>
            {detail}
          </Text>
        </View>
        {season.aired > 0 ? (
          <TickButton isOn={isDone} label={t("progress.allOfWatched", { season: season.name })} onPress={() => onTick(isDone)} />
        ) : null}
      </Pressable>
    </View>
  );
}

/** An open season without episodes: specials are only fetched when someone opens them. */
function NoEpisodes({ showId, season }: { showId: number; season: SeasonProgress }) {
  const { colors } = useAppTheme();
  const { mutate: load, isError } = useMutation(loadSeasonMutation(useLibraryDb()));
  const mustLoad = !season.is_loaded;
  useEffect(() => {
    if (mustLoad) load({ showId, season: season.season });
  }, [mustLoad, load, showId, season.season]);

  if (isError) {
    return (
      <View style={styles.noEpisodes}>
        <Text style={[styles.detail, { color: colors.onSurfaceVariant }]}>{t("progress.couldntLoadEpisodes")}</Text>
        <ActionButton label={t("common.retry")} variant="text" onPress={() => load({ showId, season: season.season })} />
      </View>
    );
  }
  return (
    <View style={styles.noEpisodes}>
      {mustLoad ? (
        <Spinner size="small" />
      ) : (
        <Text style={[styles.detail, { color: colors.onSurfaceVariant }]}>{t("progress.noEpisodesListed")}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  panes: { flex: 1, flexDirection: "row" },
  pane: { flex: 1 },
  pickedName: { fontSize: 17, fontWeight: "700", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  topBar: { flexDirection: "row", alignItems: "center", paddingLeft: 4, paddingRight: 8 },
  topBarButton: { width: 48, height: 64, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 20, fontWeight: "700", paddingHorizontal: 4 },
  header: { paddingBottom: 4 },
  openAll: { alignItems: "flex-end", paddingHorizontal: 8, paddingTop: 4 },
  error: { fontSize: 13, lineHeight: 18, paddingHorizontal: 20, paddingTop: 12 },
  season: { paddingHorizontal: 12, paddingVertical: 4 },
  seasonButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 64,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 10,
    borderRadius: 16,
    overflow: "hidden",
  },
  seasonText: { flex: 1, gap: 2 },
  seasonName: { fontSize: 16, fontWeight: "700" },
  detail: { fontSize: 13, lineHeight: 18 },
  noEpisodes: { alignItems: "center", gap: 4, paddingVertical: 16 },
  dialogText: { fontSize: 14, lineHeight: 20 },
});

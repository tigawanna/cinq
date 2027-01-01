import type { MediaType } from "@cinq/tmdb";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState, type ReactElement } from "react";
import { SectionList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Notices } from "@/components/progress/Notices";
import { useCatalogueRefresh } from "@/components/progress/use-catalogue-refresh";
import { SegmentedSwitch } from "@/components/shared/ui/SegmentedSwitch";
import { useTabBarInset } from "@/components/shared/ui/TabBar";
import { useTabBarScroll } from "@/components/shared/ui/tab-bar-scroll";
import { UndoBar, type Undoable } from "@/components/shared/ui/UndoBar";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { setEpisodeWatchedMutation, useTrackedMovies, useTrackedShows } from "@/data-access-layer/library/progress/queries";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { contentWidth, useWindowSize } from "@/hooks/use-window-size";
import { useToday } from "@/hooks/use-today";
import { t } from "@/locales/text";
import { useTrakt } from "@/store/trakt-store";
import { trackedSections } from "./tracked-sections";
import { TrackedMovieRow, TrackedShowRow, type NextEpisode } from "./TrackedRows";

const TYPES = [
  { value: "tv", label: t("common.shows") },
  { value: "movie", label: t("common.movies") },
] as const;

/** The Tracked tab: everything you watched, newest first. With room for both, shows and movies side by side. */
export function TrackedScreen() {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const { isTwoPane } = useWindowSize();
  const bottomInset = useTabBarInset();
  const shows = useTrackedShows();
  const movies = useTrackedMovies();
  const [mediaType, setMediaType] = useState<MediaType>("tv");
  const db = useLibraryDb();
  const { mutate: setEpisodeWatched } = useMutation(setEpisodeWatchedMutation(db));
  const [lastTick, setLastTick] = useState<Undoable | null>(null);
  const isEmpty = shows.length + movies.length === 0;

  const tick = ({ showId, season, episode, label }: NextEpisode) => {
    setEpisodeWatched({ showId, season, episode, watched: true });
    setLastTick({ label, undo: () => setEpisodeWatched({ showId, season, episode, watched: false }) });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <View style={[!isTwoPane && contentWidth.rows, styles.header, { paddingTop: top + 16 }]}>
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.onSurface }]}>
          {t("app.tracked")}
        </Text>
        {isTwoPane || isEmpty ? null : (
          <SegmentedSwitch size="medium" options={TYPES} value={mediaType} onChange={setMediaType} style={styles.types} />
        )}
      </View>
      {isEmpty ? (
        <NothingTracked />
      ) : (
        <View style={styles.panes}>
          {TYPES.map(({ value, label }) =>
            isTwoPane || value === mediaType ? (
              <View key={value} style={styles.container}>
                {isTwoPane ? (
                  <Text accessibilityRole="header" style={[styles.paneTitle, { color: colors.onSurfaceVariant }]}>
                    {label}
                  </Text>
                ) : null}
                {value === "tv" ? (
                  <Months
                    titles={shows}
                    renderRow={(show) => <TrackedShowRow show={show} onTick={tick} />}
                    empty={{ title: t("tracked.noShows"), message: t("tracked.noShowsHint") }}
                    hasNotices
                  />
                ) : (
                  <Months
                    titles={movies}
                    renderRow={(movie) => <TrackedMovieRow movie={movie} />}
                    empty={{ title: t("tracked.noMovies"), message: t("tracked.noMoviesHint") }}
                    // Only one of the two says what is wrong or offers alerts.
                    hasNotices={!isTwoPane}
                  />
                )}
              </View>
            ) : null,
          )}
        </View>
      )}
      <UndoBar last={lastTick} bottom={bottomInset} onDismiss={() => setLastTick(null)} />
    </View>
  );
}

/** What this tab is for, and how Trakt fills it. */
function NothingTracked() {
  const router = useRouter();
  const { isConnected, isInSync, isSyncing } = useTrakt();
  if (isConnected && isInSync) {
    return (
      <EmptyScreen
        icon="check"
        tone="primary"
        title={t("tracked.nothingYet")}
        message={isSyncing ? t("tracked.gettingHistory") : t("tracked.inSyncHint")}
        actionLabel={isSyncing ? undefined : t("common.findSomethingToWatch")}
        onAction={() => router.navigate("/")}
      />
    );
  }
  return (
    <EmptyScreen
      icon="check"
      tone="primary"
      title={t("tracked.nothingYet")}
      message={isConnected ? t("tracked.turnOnSyncHint") : t("tracked.connectHint")}
      actionLabel={isConnected ? t("tracked.openTraktSettings") : t("trakt.connectTrakt")}
      onAction={() => router.push("/trakt")}
    />
  );
}

function Months<Title extends { key: string; watched_at: number }>({
  titles,
  renderRow,
  empty,
  hasNotices,
}: {
  titles: Title[];
  renderRow: (title: Title) => ReactElement;
  empty: { title: string; message: string };
  hasNotices: boolean;
}) {
  const { colors } = useAppTheme();
  const today = useToday();
  const bottomInset = useTabBarInset();
  const onScroll = useTabBarScroll(bottomInset);
  const { failed, refreshControl } = useCatalogueRefresh();
  const sections = useMemo(() => trackedSections(titles, today), [titles, today]);
  return (
    <SectionList
      sections={sections}
      onScroll={onScroll}
      keyExtractor={(title) => title.key}
      renderItem={({ item }) => renderRow(item)}
      renderSectionHeader={({ section }) => (
        <Text accessibilityRole="header" style={[styles.month, { color: colors.onSurface }]}>
          {section.title}
        </Text>
      )}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={hasNotices ? <Notices failed={failed} /> : undefined}
      ListEmptyComponent={<EmptyScreen icon="check" tone="primary" {...empty} />}
      contentContainerStyle={[contentWidth.rows, { paddingBottom: bottomInset + 8 }]}
      showsVerticalScrollIndicator={false}
      refreshControl={refreshControl}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  panes: { flex: 1, flexDirection: "row" },
  paneTitle: { fontSize: 15, fontWeight: "700", paddingHorizontal: 20, paddingTop: 4 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingLeft: 20,
    paddingRight: 12,
    paddingBottom: 12,
  },
  heading: { fontSize: 28, fontWeight: "700", letterSpacing: -0.4 },
  types: { width: 164 },
  month: { fontSize: 17, fontWeight: "700", paddingHorizontal: 20, paddingTop: 16, paddingBottom: 10 },
});

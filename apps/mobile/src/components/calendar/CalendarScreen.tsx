import type { MediaType } from "@cinq/tmdb";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { SectionList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Notices } from "@/components/progress/Notices";
import { TitleRow } from "@/components/progress/TitleRow";
import { useCatalogueRefresh } from "@/components/progress/use-catalogue-refresh";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { useTabBarScroll } from "@/components/shared/ui/tab-bar-scroll";
import { SegmentedSwitch } from "@/components/shared/ui/SegmentedSwitch";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { useAnnouncedSeasons, useMovies, useSeasonRuns } from "@/data-access-layer/library/progress/queries";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { contentWidth, useWindowSize } from "@/hooks/use-window-size";
import { useToday } from "@/hooks/use-today";
import { useCalendarView } from "@/store/calendar-view-store";
import { useRegion } from "@/data-access-layer/library/settings/queries";
import { announcedRow, calendarSections, movieRow, seasonRow, type CalendarRow } from "./calendar-rows";

const TYPES = [
  { value: "tv", label: "Shows" },
  { value: "movie", label: "Movies" },
] as const;

/** The Calendar tab: when everything in your lists comes out, month by month. With room for both, shows and movies side by side. */
export function CalendarScreen() {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const { mediaType, setMediaType } = useCalendarView();
  const { isTwoPane } = useWindowSize();
  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <View style={[!isTwoPane && contentWidth.rows, styles.header, { paddingTop: top + 16 }]}>
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.onSurface }]}>
          Calendar
        </Text>
        {isTwoPane ? null : (
          <SegmentedSwitch
            size="medium"
            options={TYPES}
            value={mediaType}
            onChange={setMediaType}
            style={styles.types}
          />
        )}
      </View>
      <View style={styles.panes}>
        {TYPES.map(({ value, label }) =>
          isTwoPane || value === mediaType ? (
            <View key={value} style={styles.container}>
              {isTwoPane ? (
                <Text accessibilityRole="header" style={[styles.paneTitle, { color: colors.onSurfaceVariant }]}>
                  {label}
                </Text>
              ) : null}
              {/* Only one of the two says what is wrong or offers alerts. */}
              {value === "tv" ? <Shows hasNotices /> : <Movies hasNotices={!isTwoPane} />}
            </View>
          ) : null,
        )}
      </View>
    </View>
  );
}

function Shows({ hasNotices }: { hasNotices: boolean }) {
  const today = useToday();
  const runs = useSeasonRuns();
  const announced = useAnnouncedSeasons();
  const rows = useMemo(
    () => [...runs.map((run) => seasonRow(run, today)), ...announced.map(announcedRow)],
    [runs, announced, today],
  );
  return <Months type="tv" rows={rows} hasNotices={hasNotices} />;
}

function Movies({ hasNotices }: { hasNotices: boolean }) {
  const today = useToday();
  const region = useRegion();
  const movies = useMovies();
  const rows = useMemo(
    () => movies.map((movie) => movieRow(movie, today, region)).filter((row) => row !== null),
    [movies, today, region],
  );
  return <Months type="movie" rows={rows} hasNotices={hasNotices} />;
}

const EMPTY: Record<MediaType, { title: string; message: string }> = {
  tv: {
    title: "No shows with a date yet",
    message: "Save a show to a list. You'll see here which month it starts, and whether it is still running.",
  },
  movie: {
    title: "No movies with a date yet",
    message: "Save a movie to a list, also one that isn't out. You'll see here when it comes to theatres and to digital.",
  },
};

function Months({ type, rows, hasNotices }: { type: MediaType; rows: CalendarRow[]; hasNotices: boolean }) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const today = useToday();
  const bottomInset = useFloatingTabBarInset();
  const onScroll = useTabBarScroll(bottomInset);
  const { failed, refreshControl } = useCatalogueRefresh();
  const [showOlder, setShowOlder] = useState(false);
  const { sections, olderCount } = useMemo(
    () => calendarSections(rows, today, showOlder),
    [rows, today, showOlder],
  );

  return (
    <SectionList
      sections={sections}
      onScroll={onScroll}
      keyExtractor={(row) => row.key}
      renderItem={({ item }) => (
        <TitleRow
          type={item.type}
          id={item.id}
          title={item.title}
          posterPath={item.posterPath}
          main={item.main}
          detail={item.detail}
          status={item.status}
          isStatusActive={item.state === "now"}
        />
      )}
      renderSectionHeader={({ section }) => (
        <Text
          accessibilityRole="header"
          style={[styles.month, { color: section.isThisMonth ? colors.primary : colors.onSurface }]}
        >
          {section.title}
        </Text>
      )}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <>
          {hasNotices ? <Notices failed={failed} /> : null}
          {olderCount > 0 ? (
            <View style={styles.older}>
              <ActionButton
                label={showOlder ? "Hide older ones" : `Show ${olderCount} older`}
                variant="text"
                onPress={() => setShowOlder(!showOlder)}
              />
            </View>
          ) : null}
        </>
      }
      ListEmptyComponent={
        <EmptyScreen
          icon="calendar"
          tone="primary"
          title={olderCount > 0 ? "Nothing new or coming" : EMPTY[type].title}
          message={olderCount > 0 ? "Everything you saved came out a while ago." : EMPTY[type].message}
          actionLabel="Find something to watch"
          onAction={() => router.navigate("/")}
        />
      }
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
  older: { alignItems: "center", paddingTop: 4 },
});

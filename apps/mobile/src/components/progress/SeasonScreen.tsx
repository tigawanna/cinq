import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import {
  loadSeasonMutation,
  setSeasonWatchedMutation,
  useSeason,
} from "@/data-access-layer/library/progress/queries";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { useToday } from "@/hooks/use-today";
import { t } from "@/locales/text";
import { EpisodeRow, isOut } from "./EpisodeRow";
import { useEpisodeTicks } from "./use-episode-ticks";

/** The episodes of one season: when each comes out, and which you watched. */
export function SeasonScreen({ showId, season }: { showId: number; season: number }) {
  const { colors } = useAppTheme();
  const { top, bottom } = useSafeAreaInsets();
  const router = useRouter();
  const today = useToday();
  const db = useLibraryDb();
  const { season: facts, episodes } = useSeason(showId, season);
  const { mutate: load, ...loading } = useMutation(loadSeasonMutation(db));
  const watchSeason = useMutation(setSeasonWatchedMutation(db));
  const { tick, question, couldNotLoadEarlier } = useEpisodeTicks(showId);

  const mustLoad = facts?.is_loaded === false;
  useEffect(() => {
    if (mustLoad) load({ showId, season });
  }, [mustLoad, load, showId, season]);

  const isDone = episodes.some((row) => isOut(row, today)) && episodes.every((row) => row.is_watched || !isOut(row, today));

  let body: React.ReactNode;
  if (!facts) {
    body = <EmptyScreen icon="tv" title={t("progress.seasonNotFound")} message={t("progress.seasonNotFoundHint")} />;
  } else if (episodes.length > 0) {
    body = (
      <FlatList
        data={episodes}
        keyExtractor={(row) => row.key}
        contentContainerStyle={[contentWidth.rows, { paddingBottom: bottom + 24 }]}
        initialNumToRender={14}
        renderItem={({ item }) => <EpisodeRow row={item} today={today} onTick={tick} />}
        ListHeaderComponent={
          <View style={styles.actions}>
            <ActionButton
              label={isDone ? t("progress.markAllAsNotWatched") : t("progress.markAllAsWatched")}
              variant="tonal"
              disabled={watchSeason.isPending || !episodes.some((row) => isOut(row, today))}
              onPress={() => watchSeason.mutate({ showId, season, today, watched: !isDone })}
            />
            {couldNotLoadEarlier ? (
              <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.error }]}>
                {t("progress.couldntLoadEarlier")}
              </Text>
            ) : null}
          </View>
        }
      />
    );
  } else if (loading.isError) {
    body = (
      <EmptyScreen
        icon="cloud_off"
        title={t("progress.couldntLoadEpisodesTitle")}
        message={t("common.checkConnection")}
        actionLabel={t("common.retry")}
        onAction={() => load({ showId, season })}
      />
    );
  } else if (facts.is_loaded) {
    body = <EmptyScreen icon="tv" title={t("progress.noEpisodesYet")} message={t("progress.noEpisodesHint")} />;
  } else body = <LoadingScreen />;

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
        <View style={styles.heading}>
          <Text numberOfLines={1} accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>
            {facts?.name ?? t("progress.season")}
          </Text>
          <Text numberOfLines={1} style={[styles.detail, { color: colors.onSurfaceVariant }]}>
            {facts?.show_title ?? ""}
          </Text>
        </View>
      </View>

      {body}

      {question}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4 },
  topBarButton: { width: 48, height: 64, alignItems: "center", justifyContent: "center" },
  heading: { flex: 1, paddingHorizontal: 4 },
  title: { fontSize: 20, fontWeight: "700" },
  detail: { fontSize: 13, lineHeight: 18 },
  actions: { paddingHorizontal: 16, paddingVertical: 8, gap: 8, alignItems: "flex-start" },
  error: { fontSize: 13, lineHeight: 18 },
});

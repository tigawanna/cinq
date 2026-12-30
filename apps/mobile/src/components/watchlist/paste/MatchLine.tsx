import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { MediaType } from "@cinq/tmdb";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { SegmentedSwitch } from "@/components/shared/ui/SegmentedSwitch";
import { ErrorScreen } from "@/components/state-screens/ErrorScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { toApiError } from "@/data-access-layer/tmdb/live-queries";
import { searchInfiniteQueryOptions } from "@/data-access-layer/tmdb/query-options";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { t } from "@/locales/text";
import { getReleaseYear, type MediaLike } from "@/types/unified-media";
import { MatchRow } from "./MatchRow";
import { closestYearFirst, type PastedLine } from "./pasted-lines";

const TYPES = [
  { value: "movie", label: t("common.movies"), icon: "movie" },
  { value: "tv", label: t("common.shows"), icon: "tv" },
] as const satisfies readonly { value: MediaType; label: string; icon: AppIconName }[];

/** The first page of the search for a line. Also loaded for the next line, so that it is there at once. */
export const lineSearchOptions = (query: string, type: MediaType) => ({
  ...searchInfiniteQueryOptions(query, type),
  // Nobody is typing here, and "M" and "X" are movies.
  enabled: query.trim() !== "",
});

type OnPick = (media: MediaLike, isSaved: boolean) => void;

/** One line: what it says as a search that you can change, and the titles it could be. */
export function MatchLine({ line, listId, onPick }: { line: PastedLine; listId: string; onPick: OnPick }) {
  const { colors } = useAppTheme();
  const [query, setQuery] = useState(line.title);
  const [type, setType] = useState(line.type);
  const [settled] = useDebouncedValue(query, { wait: 350 });
  const search = settled.trim();

  return (
    <View style={styles.flex}>
      <View style={[contentWidth.rows, styles.controls]}>
        <View style={styles.searchBlock}>
          <View style={[styles.search, { backgroundColor: colors.surfaceContainerHigh }]}>
            <AppIcon name="search" size={22} color={colors.onSurfaceVariant} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={type === "movie" ? t("discover.searchMovies") : t("discover.searchShows")}
              placeholderTextColor={colors.onSurfaceVariant}
              accessibilityLabel={t("paste.searchForThisLine")}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              style={[styles.input, { color: colors.onSurface }]}
            />
            {query ? (
              <Pressable
                onPress={() => setQuery("")}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t("common.clearSearch")}
              >
                <AppIcon name="close" size={20} color={colors.onSurfaceVariant} />
              </Pressable>
            ) : null}
          </View>
          {line.text !== line.title ? (
            <Text numberOfLines={2} style={[styles.original, { color: colors.onSurfaceVariant }]}>
              {t("paste.youWrote", { line: line.text })}
            </Text>
          ) : null}
        </View>
        <SegmentedSwitch
          options={TYPES}
          value={type}
          onChange={setType}
          style={styles.switch}
        />
      </View>
      {search === "" ? null : (
        <Matches
          // Shows must not stand under "Movies" until the movies are there.
          key={type}
          query={search}
          type={type}
          year={line.year}
          listId={listId}
          canRemove={line.outcome === "added"}
          onPick={onPick}
          onSwitchType={() => setType(type === "movie" ? "tv" : "movie")}
        />
      )}
    </View>
  );
}

function Matches({
  query,
  type,
  year,
  listId,
  canRemove,
  onPick,
  onSwitchType,
}: {
  query: string;
  type: MediaType;
  year: string | null;
  listId: string;
  canRemove: boolean;
  onPick: OnPick;
  onSwitchType: () => void;
}) {
  const { colors } = useAppTheme();
  const search = useInfiniteQuery({ ...lineSearchOptions(query, type), placeholderData: keepPreviousData });
  // One page is enough: changing the search finds a title sooner than scrolling does.
  const results = closestYearFirst(search.data?.pages[0]?.results ?? [], year, getReleaseYear);

  if (search.isPending) return <LoadingScreen label={t("discover.searching", { query })} />;
  if (search.isError && results.length === 0) {
    return <ErrorScreen error={toApiError(search.error)} onRetry={() => void search.refetch()} />;
  }
  return (
    <FlatList
      data={results}
      keyExtractor={(media) => String(media.id)}
      renderItem={({ item }) => (
        // Search endpoints can omit media_type when scoped to one type.
        <MatchRow media={{ ...item, media_type: type }} listId={listId} canRemove={canRemove} onPick={onPick} />
      )}
      contentContainerStyle={[contentWidth.rows, styles.results]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>
            {type === "movie" ? t("discover.noMoviesMatch", { query }) : t("discover.noShowsMatch", { query })}
          </Text>
          <Text style={[styles.emptyText, { color: colors.onSurfaceVariant }]}>
            {type === "movie" ? t("paste.lookInShows") : t("paste.lookInMovies")}
          </Text>
          <ActionButton
            label={type === "movie" ? t("discover.searchShows") : t("discover.searchMovies")}
            variant="tonal"
            onPress={onSwitchType}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  controls: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 12, flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start" },
  // Below each other unless both fit. By layout alone, so that it is right at once after a turn.
  switch: { flexGrow: 1, flexShrink: 1, flexBasis: 240 },
  searchBlock: { flexGrow: 1000, flexShrink: 1, flexBasis: 280, gap: 6 },
  search: { height: 52, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 26, paddingHorizontal: 16 },
  input: { flex: 1, fontSize: 17, fontWeight: "600", paddingVertical: 0 },
  original: { fontSize: 13, lineHeight: 18, paddingHorizontal: 16 },
  results: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, gap: 8 },
  empty: { alignItems: "flex-start", gap: 8, paddingHorizontal: 4, paddingTop: 20 },
  emptyTitle: { fontSize: 20, lineHeight: 26, fontWeight: "700" },
  emptyText: { fontSize: 15, lineHeight: 21, marginBottom: 6 },
});

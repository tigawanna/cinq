import { useLocalSearchParams } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookmarkButton } from "@/components/watchlist/quick-add/BookmarkButton";
import { createDbHandle, type AppDb } from "@/data-access-layer/event-sourced/collection";
import { EventSourcedDbContext } from "@/data-access-layer/event-sourced/provider";
import * as collectionRows from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import { SavedTitlesProvider, useSavedIn } from "@/data-access-layer/event-sourced/saved-titles";
import { useWatchlistItems, useWatchlists } from "@/data-access-layer/event-sourced/watchlist-queries";
import { createSqliteDbHandle, type SqliteDb } from "@/data-access-layer/event-sourced-sqlite/database";
import {
  SqliteSavedTitlesProvider,
  useSqliteWatchlistItems,
  useSqliteWatchlists,
} from "@/data-access-layer/event-sourced-sqlite/queries";
import * as sqliteRows from "@/data-access-layer/event-sourced-sqlite/watchlist-rows";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import type { MediaLike } from "@/types/unified-media";
import { listIdAt, runComparison, TARGET, type EngineUnderTest, type Stage } from "./run-comparison";

type Report = (shown: string) => void;

const LIST_ID = listIdAt(1);

/** About as many posters as stay mounted around the screen, half of them saved. */
const CARDS: MediaLike[] = [
  TARGET,
  ...Array.from({ length: 29 }, (_, index) => ({
    id: index < 15 ? index + 1 : 8_000_000 + index,
    media_type: "movie" as const,
    title: `Feed ${index}`,
    poster_path: null,
    backdrop_path: null,
  })),
];

function useReport(report: Report, shown: string | null) {
  useLayoutEffect(() => {
    if (shown !== null) report(shown);
  }, [report, shown]);
}

function Bookmarks({ report }: { report: Report }) {
  const saved = useSavedIn(TARGET.media_type, TARGET.id).length > 0;
  // A title that is always saved: false until the library has loaded.
  const ready = useSavedIn("movie", 1).length > 0;
  let shown: string | null = null;
  if (ready) shown = saved ? "saved" : "removed";
  useReport(report, shown);
  return (
    <View style={styles.cards}>
      {CARDS.map((media) => (
        <BookmarkButton key={media.id} media={media} />
      ))}
    </View>
  );
}

function Lists({ lists, isLoading, report }: ReturnType<typeof useWatchlists> & { report: Report }) {
  const titles = lists.reduce((sum, list) => sum + list.count, 0);
  useReport(report, isLoading ? null : `${lists.length} lists, ${titles} titles`);
  return lists.map((list) => <Text key={list.id}>{`${list.name} ${list.count} ${list.posters.join()}`}</Text>);
}

function Titles({ items, isLoading, report }: ReturnType<typeof useSqliteWatchlistItems> & { report: Report }) {
  useReport(report, isLoading ? null : `${items.length} titles`);
  // The app draws a virtual list, so only the first screen of it.
  return items.slice(0, 12).map((item) => <Text key={item.key}>{item.title}</Text>);
}

const CollectionLists = ({ report }: { report: Report }) => <Lists {...useWatchlists()} report={report} />;
const CollectionTitles = ({ report }: { report: Report }) => <Titles {...useWatchlistItems(LIST_ID)} report={report} />;
const SqliteLists = ({ db, report }: { db: SqliteDb; report: Report }) => (
  <Lists {...useSqliteWatchlists(db)} report={report} />
);
const SqliteTitles = ({ db, report }: { db: SqliteDb; report: Report }) => (
  <Titles {...useSqliteWatchlistItems({ db, listId: LIST_ID })} report={report} />
);

function createCollectionEngine(): EngineUnderTest {
  const file = "cinq-comparison-collection.sqlite";
  const handle = createDbHandle(file);
  const db: AppDb = handle.db;
  return {
    name: "collection",
    file,
    open: handle.ensureDb,
    close: handle.close,
    toggle: (media) => collectionRows.toggleInList({ db, media, listId: "watchlist" }),
    importItems: (items) => collectionRows.mergeWatchlists({ db, incoming: { lists: [], items } }),
    render: (probe, id, report) => {
      let content: ReactNode = <CollectionTitles report={report} />;
      if (probe === "lists") content = <CollectionLists report={report} />;
      if (probe === "bookmarks") {
        content = (
          <SavedTitlesProvider queryKey={["comparison", id]}>
            <Bookmarks report={report} />
          </SavedTitlesProvider>
        );
      }
      return <EventSourcedDbContext value={db}>{content}</EventSourcedDbContext>;
    },
  };
}

function createSqliteEngine(): EngineUnderTest {
  const file = "cinq-comparison-sqlite.sqlite";
  const handle = createSqliteDbHandle(file);
  let db: SqliteDb;
  return {
    name: "sqlite",
    file,
    open: async () => {
      db = await handle.ensureDb();
    },
    close: handle.close,
    toggle: (media) => sqliteRows.toggleInList({ db, media, listId: "watchlist" }),
    importItems: (items) => sqliteRows.mergeWatchlists({ db, incoming: { lists: [], items } }),
    render: (probe, id, report) => {
      if (probe === "lists") return <SqliteLists db={db} report={report} />;
      if (probe === "one list") return <SqliteTitles db={db} report={report} />;
      return (
        <SqliteSavedTitlesProvider db={db}>
          <Bookmarks report={report} />
        </SqliteSavedTitlesProvider>
      );
    },
  };
}

/**
 * Times the app's current library against `event-sourced-sqlite`, each in its own
 * file. Open `cinq://comparison?sizes=1000&from=<folder>` in a release build. The
 * folder holds `collection-<size>.sqlite` and `sqlite-<size>.sqlite`.
 * Results are on screen and in the device log as "[comparison]".
 */
export function ComparisonScreen() {
  const { colors } = useAppTheme();
  const { top, bottom } = useSafeAreaInsets();
  const { sizes, from } = useLocalSearchParams<{ sizes?: string; from?: string }>();
  const [lines, setLines] = useState<string[]>([]);
  const [mounted, setMounted] = useState<{ id: string; content: ReactNode } | null>(null);
  const started = useRef(false);

  useEffect(() => {
    // Opened by link, there is no startup screen to hide the splash.
    void SplashScreen.hideAsync();
    const wanted = (sizes ?? "").split(",").map(Number).filter((size) => size > 0);
    if (wanted.length === 0 || !from || started.current) return;
    started.current = true;

    const log = (label: string, value: unknown) => {
      const line = `${label}: ${JSON.stringify(value)}`;
      console.log(`[comparison] ${line}`);
      setLines((all) => [...all, line]);
    };
    let mounts = 0;
    let shown: string | null = null;
    let waiting: { shown: string; resolve: () => void } | null = null;
    const shows = (expected: string) =>
      new Promise<void>((resolve) => {
        if (shown === expected) resolve();
        else waiting = { shown: expected, resolve };
      });
    const report = (current: string) => {
      shown = current;
      if (waiting?.shown !== current) return;
      waiting.resolve();
      waiting = null;
    };
    const stage: Stage = {
      shows,
      mount: (engine, probe, expected) => {
        shown = null;
        const id = `${mounts++}`;
        setMounted({ id, content: engine.render(probe, id, report) });
        return shows(expected);
      },
      unmount: async () => {
        setMounted(null);
        // Let the old query go before the next one starts.
        await new Promise((resolve) => setTimeout(resolve, 100));
      },
    };
    runComparison([createCollectionEngine(), createSqliteEngine()], { sizes: wanted, from }, stage, log)
      .catch((error: unknown) => log("failed", error instanceof Error ? error.message : String(error)))
      .finally(() => setMounted(null));
  }, [sizes, from]);

  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 24 }]}
    >
      <Text style={[styles.title, { color: colors.onSurface }]}>Library comparison</Text>
      <Text style={{ color: colors.onSurfaceVariant }}>Uses its own databases, not your lists. Keep this screen open.</Text>
      {mounted ? <View key={mounted.id}>{mounted.content}</View> : null}
      {lines.map((line, index) => (
        <Text key={index} selectable style={[styles.line, { color: colors.onSurface }]}>
          {line}
        </Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: "600" },
  cards: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  line: { fontFamily: "monospace", fontSize: 12 },
});

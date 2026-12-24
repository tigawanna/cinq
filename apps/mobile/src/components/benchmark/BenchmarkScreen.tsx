import { createCollection, eq, localOnlyCollectionOptions, useLiveQuery } from "@tanstack/react-db";
import { useLocalSearchParams } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BookmarkButton } from "@/components/watchlist/quick-add/BookmarkButton";
import type { AppDb } from "@/data-access-layer/event-sourced/collection";
import { EventSourcedDbContext, useEventSourcedDb } from "@/data-access-layer/event-sourced/provider";
import {
  groupByTitle,
  SavedTitlesContext,
  SavedTitlesProvider,
  useSavedIn,
} from "@/data-access-layer/event-sourced/saved-titles";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import type { MediaLike } from "@/types/unified-media";
import { runBenchmark, TARGET, type Approach, type Stage } from "./run-benchmark";

const DEFAULT_SIZES = [100, 1000, 10_000];

/** Ten pages of Discover, half of them saved. */
const FEED: MediaLike[] = [
  TARGET,
  ...Array.from({ length: 199 }, (_, i) => ({
    id: i < 100 ? i : 8_000_000 + i,
    media_type: "movie" as const,
    title: `Feed ${i}`,
    poster_path: null,
    backdrop_path: null,
  })),
];
/** About as many posters as stay mounted around the screen. */
const CARDS = FEED.slice(0, 30);

const feed = createCollection(
  localOnlyCollectionOptions({ id: "benchmark-feed", getKey: (media: MediaLike) => media.id, initialData: FEED }),
);

/** The alternative to `SavedTitlesProvider`: the feed's own query finds what is saved. */
function JoinedSavedTitles({ queryKey, children }: { queryKey: string[]; children: ReactNode }) {
  const db = useEventSourcedDb();
  const { data } = useLiveQuery({
    queryKey,
    query: (q) =>
      q
        .from({ media: feed })
        .innerJoin({ item: db.collections.watchlist_items }, ({ media, item }) => eq(media.id, item.id))
        .select(({ item }) => ({ id: item.id, media_type: item.media_type, list_id: item.list_id })),
  });
  const saved = useMemo(() => groupByTitle(data), [data]);
  return <SavedTitlesContext value={saved}>{children}</SavedTitlesContext>;
}

function Bookmarks({ onShown }: { onShown: (saved: boolean, ready: boolean) => void }) {
  const saved = useSavedIn(TARGET.media_type, TARGET.id).length > 0;
  // A title that is always saved: false until the query has loaded.
  const ready = useSavedIn("movie", 0).length > 0;
  useLayoutEffect(() => onShown(saved, ready), [onShown, saved, ready]);
  return (
    <View style={styles.cards}>
      {CARDS.map((media) => (
        <BookmarkButton key={media.id} media={media} />
      ))}
    </View>
  );
}

/**
 * Times the saved-title lookups at different library sizes, in its own database.
 * Open `cinq://benchmark?sizes=100,1000` in a release build to run it straight away.
 * Add `&from=<folder>` to copy in ready-made `<size>.sqlite` libraries instead of importing.
 * Results are on screen and in the device log as "[benchmark]".
 */
export function BenchmarkScreen() {
  const { colors } = useAppTheme();
  const { top, bottom } = useSafeAreaInsets();
  const params = useLocalSearchParams<{ sizes?: string; from?: string }>();
  const [lines, setLines] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [mounted, setMounted] = useState<{ approach: Approach; db: AppDb; queryKey: string[] } | null>(null);
  const shown = useRef({ saved: false, ready: false });
  const waiting = useRef<{ saved: boolean; resolve: () => void } | null>(null);
  const started = useRef(false);

  const onShown = useCallback((saved: boolean, ready: boolean) => {
    shown.current = { saved, ready };
    if (ready && waiting.current?.saved === saved) {
      waiting.current.resolve();
      waiting.current = null;
    }
  }, []);

  const run = useCallback(async (sizes: number[], from?: string) => {
    const log = (label: string, value: unknown) => {
      const line = `${label}: ${JSON.stringify(value)}`;
      console.log(`[benchmark] ${line}`);
      setLines((all) => [...all, line]);
    };
    const shows = (saved: boolean) =>
      new Promise<void>((resolve) => {
        waiting.current = { saved, resolve };
      });
    let mounts = 0;
    const stage: Stage = {
      shows,
      mount: (approach, db) => {
        const ready = shows(false);
        setMounted({ approach, db, queryKey: ["benchmark", approach, `${Date.now()}-${mounts++}`] });
        return ready;
      },
      unmount: async () => {
        setMounted(null);
        // Let the old query go before the next one starts.
        await new Promise((resolve) => setTimeout(resolve, 100));
      },
    };
    setRunning(true);
    setLines([]);
    try {
      await runBenchmark({ sizes, from }, stage, log);
    } catch (error) {
      log("failed", error instanceof Error ? error.message : String(error));
    } finally {
      setMounted(null);
      setRunning(false);
    }
  }, []);

  useEffect(() => {
    // Opened by link, there is no startup screen to hide the splash.
    void SplashScreen.hideAsync();
    const sizes = (params.sizes ?? "").split(",").map(Number).filter((size) => size > 0);
    if (sizes.length === 0 || started.current) return;
    started.current = true;
    void run(sizes, params.from);
  }, [params.sizes, params.from, run]);

  const Saved = mounted?.approach === "join" ? JoinedSavedTitles : SavedTitlesProvider;
  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 24 }]}
    >
      <Text style={[styles.title, { color: colors.onSurface }]}>Saved titles benchmark</Text>
      <Text style={{ color: colors.onSurfaceVariant }}>
        Uses its own database, not your lists. Stops after 10 minutes. Keep this screen open.
      </Text>
      <Pressable
        disabled={running}
        onPress={() => void run(DEFAULT_SIZES)}
        accessibilityRole="button"
        accessibilityState={{ disabled: running }}
        style={[styles.button, { backgroundColor: colors.primary, opacity: running ? 0.5 : 1 }]}
      >
        <Text style={{ color: colors.onPrimary }}>{running ? "Running…" : "Run"}</Text>
      </Pressable>
      {mounted ? (
        <EventSourcedDbContext value={mounted.db}>
          <Saved key={mounted.queryKey.join()} queryKey={mounted.queryKey}>
            <Bookmarks onShown={onShown} />
          </Saved>
        </EventSourcedDbContext>
      ) : null}
      {lines.map((line, i) => (
        <Text key={i} selectable style={[styles.line, { color: colors.onSurface }]}>
          {line}
        </Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: "600" },
  button: { alignItems: "center", borderRadius: 24, paddingVertical: 12 },
  cards: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  line: { fontFamily: "monospace", fontSize: 12 },
});

import { Directory, File } from "expo-file-system";
import { defaultDatabaseDirectory, deleteDatabaseAsync } from "expo-sqlite";
import { DEFAULT_LIST_VIEW, viewList } from "@/components/watchlist/list-view-options";
import { createDbHandle, type AppDb } from "@/data-access-layer/event-sourced/collection";
import {
  DEFAULT_LIST_ID,
  mergeWatchlists,
  toggleInList,
  watchlistKey,
  type WatchlistItem,
} from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import { groupByTitle } from "@/data-access-layer/event-sourced/saved-titles";
import type { MediaLike } from "@/types/unified-media";

// Never the app's own file: every run deletes it.
const FILE = "cinq-benchmark.sqlite";
const benchmark = createDbHandle(FILE);

const SEED_CHUNK = 500;
const OPENS = 20;
const ROUNDS = 4;
const TAPS_PER_ROUND = 10;
/** Titles added on top of a library, to see how its size slows an import. */
const EXTRA = 100;
const TIME_LIMIT_MS = 10 * 60 * 1000;

export type Approach = "map" | "join";

/** The poster every simulated tap saves or removes. Not one of the seeded titles. */
export const TARGET: MediaLike = {
  id: 9_000_000,
  media_type: "movie",
  title: "Benchmark target",
  poster_path: null,
  backdrop_path: null,
};

const seedItem = (id: number): WatchlistItem => ({
  key: watchlistKey("movie", id, DEFAULT_LIST_ID),
  list_id: DEFAULT_LIST_ID,
  id,
  media_type: "movie",
  title: `Título number ${(id * 7919) % 100_003}`,
  poster_path: `/poster-${id}.jpg`,
  backdrop_path: `/backdrop-${id}.jpg`,
  release_date: "2021-09-15",
  vote_average: id % 10,
  added_at: 1_700_000_000_000 + id,
});

function stats(times: number[]) {
  const sorted = [...times].sort((a, b) => a - b);
  const at = (share: number) =>
    Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))].toFixed(1));
  return { median: at(0.5), p95: at(0.95), max: at(1), runs: sorted.length };
}

async function time(work: () => unknown) {
  const start = performance.now();
  await work();
  return performance.now() - start;
}

type Log = (label: string, value: unknown) => void;

/** What the runner needs from the screen, to time real renders. */
export interface Stage {
  /** Renders the bookmarks. Resolves once they show whether `TARGET` is saved. */
  mount: (approach: Approach, db: AppDb) => Promise<void>;
  /** Resolves when the target's bookmark has rendered as saved or not saved. */
  shows: (saved: boolean) => Promise<void>;
  unmount: () => Promise<void>;
}

async function removeDatabase() {
  await benchmark.close();
  // Throws when there is no file yet.
  await deleteDatabaseAsync(FILE).catch(() => {});
}

/** Copies `<from>/<size>.sqlite` in as the benchmark's database. */
async function copyPrepared(from: string, size: number) {
  const toUri = (path: string) => (path.startsWith("file://") ? path : `file://${path}`);
  const directory = new Directory(toUri(defaultDatabaseDirectory));
  if (!directory.exists) directory.create({ intermediates: true });
  await new File(toUri(from), `${size}.sqlite`).copy(new File(directory, FILE));
}

async function importTitles(size: number, log: Log) {
  const { db, ensureDb, close } = benchmark;
  await ensureDb();
  const chunks: number[] = [];
  for (let from = 0; from < size; from += SEED_CHUNK) {
    const items = Array.from({ length: Math.min(SEED_CHUNK, size - from) }, (_, i) => seedItem(from + i));
    chunks.push(Math.round(await time(() => mergeWatchlists({ db, incoming: { lists: [], items } }))));
    log(`${size} import ${from + items.length}`, chunks.at(-1));
  }
  log(`${size} import total ms`, chunks.reduce((sum, ms) => sum + ms, 0));
  await close();
}

interface Options {
  sizes: number[];
  /** Folder of ready-made libraries. Without it each library is imported, which is slow. */
  from?: string;
}

async function measure(size: number, { from }: Options, stage: Stage, log: Log, checkTime: () => void) {
  const { db, ensureDb, close } = benchmark;
  await removeDatabase();
  if (from) await copyPrepared(from, size);
  else await importTitles(size, log);

  log(`${size} first open ms`, Math.round(await time(ensureDb)));
  const opens: number[] = [];
  for (let i = 0; i < OPENS; i++) {
    checkTime();
    await close();
    opens.push(await time(ensureDb));
  }
  log(`${size} open ms`, stats(opens));
  const items = db.collections.watchlist_items.toArray;
  if (items.length !== size) throw new Error(`Expected ${size} titles, found ${items.length}`);

  const results = {
    map: { mount: [] as number[], icon: [] as number[], disk: [] as number[] },
    join: { mount: [] as number[], icon: [] as number[], disk: [] as number[] },
  };
  for (let round = 0; round < ROUNDS; round++) {
    // Take turns going first, so neither always gets the warmer app.
    const order: Approach[] = round % 2 === 0 ? ["map", "join"] : ["join", "map"];
    for (const approach of order) {
      checkTime();
      const result = results[approach];
      result.mount.push(await time(() => stage.mount(approach, db)));
      for (let tap = 0; tap < TAPS_PER_ROUND; tap++) {
        const start = performance.now();
        const shown = stage.shows(tap % 2 === 0);
        const written = toggleInList({ db, media: TARGET, listId: DEFAULT_LIST_ID });
        await shown;
        result.icon.push(performance.now() - start);
        await written;
        result.disk.push(performance.now() - start);
      }
      await stage.unmount();
    }
  }
  for (const approach of ["map", "join"] as const) {
    const { mount, icon, disk } = results[approach];
    log(`${size} ${approach}`, { mount: stats(mount), tapToIcon: stats(icon), tapToDisk: stats(disk) });
  }

  const searches: number[] = [];
  const loops: number[] = [];
  for (let i = 0; i < 20; i++) {
    searches.push(await time(() => viewList(items, DEFAULT_LIST_VIEW, `number ${i % 10}`)));
    loops.push(await time(() => groupByTitle(items)));
  }
  log(`${size} search filter and sort`, stats(searches));
  log(`${size} build map`, stats(loops));

  checkTime();
  const extra = Array.from({ length: EXTRA }, (_, i) => seedItem(5_000_000 + i));
  const adding = await time(() => mergeWatchlists({ db, incoming: { lists: [], items: extra } }));
  log(`${size} import ${EXTRA} more ms`, Math.round(adding));
  await removeDatabase();
}

export async function runBenchmark(options: Options, stage: Stage, log: Log) {
  const start = performance.now();
  const checkTime = () => {
    if (performance.now() - start > TIME_LIMIT_MS) throw new Error("Stopped at the 10 minute limit");
  };
  for (const size of options.sizes) await measure(size, options, stage, log, checkTime);
  log("done", options.sizes);
}

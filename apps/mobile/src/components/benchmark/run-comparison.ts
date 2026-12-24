import { Directory, File } from "expo-file-system";
import { defaultDatabaseDirectory, deleteDatabaseAsync } from "expo-sqlite";
import type { ReactNode } from "react";
import type { WatchlistItem } from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import type { MediaLike } from "@/types/unified-media";

/** Lists in the prepared libraries; each holds the same number of titles. */
export const LISTS = 20;
export const listIdAt = (index: number) => (index === 0 ? "watchlist" : `list-${index}`);

const ROUNDS = 10;
const TAPS = 20;
const EXTRA = 100;
const TIME_LIMIT_MS = 9 * 60 * 1000;

/** Not one of the prepared titles. */
export const TARGET: MediaLike = {
  id: 9_000_000,
  media_type: "movie",
  title: "Benchmark target",
  poster_path: null,
  backdrop_path: null,
};

export type Probe = "bookmarks" | "lists" | "one list";

/** One library under test. `render` draws what the app draws, and reports what it shows. */
export interface EngineUnderTest {
  name: string;
  /** Never the app's own file: every run deletes it. */
  file: string;
  open: () => Promise<unknown>;
  close: () => Promise<void>;
  toggle: (media: MediaLike) => Promise<unknown>;
  importItems: (items: WatchlistItem[]) => Promise<unknown>;
  render: (probe: Probe, id: string, report: (shown: string) => void) => ReactNode;
}

export interface Stage {
  /** Renders a probe. Resolves once it reports `shown`. */
  mount: (engine: EngineUnderTest, probe: Probe, shown: string) => Promise<void>;
  /** Resolves when the mounted probe reports `shown`. */
  shows: (shown: string) => Promise<void>;
  unmount: () => Promise<void>;
}

type Log = (label: string, value: unknown) => void;

const toUri = (path: string) => (path.startsWith("file://") ? path : `file://${path}`);

async function prepare(engine: EngineUnderTest, size: number, from: string) {
  await engine.close();
  // Throws when there is no file yet.
  await deleteDatabaseAsync(engine.file).catch(() => {});
  const directory = new Directory(toUri(defaultDatabaseDirectory));
  if (!directory.exists) directory.create({ intermediates: true });
  await new File(toUri(from), `${engine.name}-${size}.sqlite`).copy(new File(directory, engine.file));
}

function stats(times: number[]) {
  const sorted = [...times].sort((a, b) => a - b);
  const at = (share: number) => Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))].toFixed(1));
  return { median: at(0.5), min: at(0), max: at(1), runs: sorted.length };
}

const extraItem = (index: number): WatchlistItem => ({
  key: `watchlist/movie:${5_000_000 + index}`,
  list_id: "watchlist",
  id: 5_000_000 + index,
  media_type: "movie",
  title: `Extra ${index}`,
  poster_path: `/extra-${index}.jpg`,
  backdrop_path: null,
  release_date: "2024-01-01",
  vote_average: 5,
  added_at: 1_750_000_000_000 + index,
});

interface Options {
  sizes: number[];
  /** Folder with `<engine>-<size>.sqlite` files holding the same titles. */
  from: string;
}

/** Times the same steps on each engine, in turns, so heat and warm-up hit both alike. */
export async function runComparison(
  engines: EngineUnderTest[],
  { sizes, from }: Options,
  stage: Stage,
  log: Log,
) {
  const startedAt = performance.now();
  for (const size of sizes) {
    const samples = new Map<string, number[]>();
    const time = async (engine: EngineUnderTest, step: string, work: () => Promise<unknown>) => {
      if (performance.now() - startedAt > TIME_LIMIT_MS) throw new Error("Stopped at the 9 minute limit");
      const start = performance.now();
      await work();
      const name = `${step} | ${engine.name}`;
      samples.set(name, [...(samples.get(name) ?? []), performance.now() - start]);
    };
    for (const engine of engines) {
      await prepare(engine, size, from);
      // Not counted: the first open after an app update may do extra work.
      await engine.open();
    }

    for (let round = 0; round < ROUNDS; round++) {
      const order = round % 2 === 0 ? engines : [...engines].reverse();
      for (const engine of order) {
        await engine.close();
        await time(engine, "start until bookmarks", async () => {
          await engine.open();
          await stage.mount(engine, "bookmarks", "removed");
        });
        await stage.unmount();
        await time(engine, "lists screen", () => stage.mount(engine, "lists", `${LISTS} lists, ${size} titles`));
        await stage.unmount();
        await time(engine, "one list", () => stage.mount(engine, "one list", `${size / LISTS} titles`));
        await stage.unmount();
      }
    }

    for (const engine of engines) {
      await stage.mount(engine, "bookmarks", "removed");
      for (let tap = 0; tap < TAPS; tap++) {
        const stored = { done: Promise.resolve() as Promise<unknown> };
        await time(engine, "tap until stored", async () => {
          await time(engine, "tap until on screen", () => {
            const shown = stage.shows(tap % 2 === 0 ? "saved" : "removed");
            stored.done = engine.toggle(TARGET);
            return shown;
          });
          await stored.done;
        });
      }
      await stage.unmount();
      const extra = Array.from({ length: EXTRA }, (_, index) => extraItem(index));
      await time(engine, `import ${EXTRA} more`, () => engine.importItems(extra));
    }

    for (const [name, times] of samples) log(`${size} ${name}`, stats(times));
    for (const engine of engines) {
      await engine.close();
      await deleteDatabaseAsync(engine.file).catch(() => {});
    }
  }
  log("done", sizes);
}

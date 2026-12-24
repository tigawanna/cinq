import { sql } from "drizzle-orm";
import type { AppDatabase } from "./open-database";

/**
 * Which lists hold each title, for every bookmark on screen. An item's key,
 * `${list_id}/${media_type}:${id}`, says it all, so no row is read.
 */
export interface SavedTitles {
  /** Maps "movie:123" to the ids of the lists holding that title. A new map after each change. */
  getSnapshot: () => ReadonlyMap<string, string[]>;
  subscribe: (listener: () => void) => () => void;
  has: (itemKey: string) => boolean;
  /** Shows a change before it is stored. The commit confirms it; `reload` takes it back. */
  show: (itemKey: string, saved: boolean) => void;
  reload: () => void;
  stop: () => void;
}

function splitKey(itemKey: string) {
  const slash = itemKey.lastIndexOf("/");
  return { listId: itemKey.slice(0, slash), title: itemKey.slice(slash + 1) };
}

export function loadSavedTitles({ db, events }: Pick<AppDatabase, "db" | "events">): SavedTitles {
  let lists: ReadonlyMap<string, string[]> = new Map();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());

  function add(map: Map<string, string[]>, itemKey: string) {
    const { listId, title } = splitKey(itemKey);
    const known = map.get(title);
    if (known) known.push(listId);
    else map.set(title, [listId]);
  }

  const has = (itemKey: string) => {
    const { listId, title } = splitKey(itemKey);
    return lists.get(title)?.includes(listId) ?? false;
  };

  function apply(changes: Iterable<readonly [itemKey: string, saved: boolean]>) {
    const next = new Map(lists);
    let changed = false;
    for (const [itemKey, saved] of changes) {
      const { listId, title } = splitKey(itemKey);
      const current = next.get(title) ?? [];
      if (current.includes(listId) === saved) continue;
      changed = true;
      const updated = saved ? [...current, listId] : current.filter((id) => id !== listId);
      if (updated.length > 0) next.set(title, updated);
      else next.delete(title);
    }
    if (!changed) return;
    lists = next;
    notify();
  }

  /** One string: every row would otherwise cross from native as its own object. */
  function readKeys(where = sql``): string[] {
    const [row] = db.all<{ keys: string | null }>(
      sql`SELECT group_concat(key, char(10)) AS keys FROM watchlist_items ${where}`,
    );
    return row?.keys ? row.keys.split("\n") : [];
  }

  function reload() {
    const next = new Map<string, string[]>();
    for (const key of readKeys()) add(next, key);
    lists = next;
    notify();
  }

  const stop = events.subscribe(({ collections }) => {
    const changed = collections.get("watchlist_items");
    if (!changed) return;
    const stored = new Set(readKeys(sql`WHERE key IN (SELECT value FROM json_each(${JSON.stringify(changed)}))`));
    apply(changed.map((key) => [String(key), stored.has(String(key))] as const));
  });
  reload();

  return {
    getSnapshot: () => lists,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    has,
    show: (itemKey, saved) => apply([[itemKey, saved]]),
    reload,
    stop,
  };
}

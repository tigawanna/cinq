import type { MediaType } from "@cinq/tmdb";

/**
 * Every table on the phone: what the user did, and what TMDB said about it so that progress and the
 * calendar work offline. Times are milliseconds since epoch, dates are YYYY-MM-DD.
 *
 * Never change a migration that was in a build: phones have run it. Add one at the end.
 */
export const MIGRATIONS: readonly string[] = [
  `
  -- One row: which library this is. Trakt is combined with a library, not with a phone.
  CREATE TABLE library (id TEXT NOT NULL);
  INSERT INTO library VALUES (lower(hex(randomblob(16))));

  -- Every change to these two is recorded by the event log, see SYNCED.
  CREATE TABLE lists (
    id TEXT PRIMARY KEY NOT NULL,               -- a UUID, or 'watchlist' for the default list
    name TEXT,                                  -- null: the default list, never renamed
    visibility TEXT NOT NULL,                   -- private | friends | public
    show_status BOOLEAN NOT NULL,               -- may others see what you have watched?
    created_at INTEGER NOT NULL
  ) WITHOUT ROWID;

  CREATE TABLE list_items (
    key TEXT PRIMARY KEY NOT NULL,              -- the event log needs one column as the key
    list_id TEXT NOT NULL,
    media_type TEXT NOT NULL,                   -- movie | tv
    tmdb_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    poster_path TEXT,
    backdrop_path TEXT,
    release_date TEXT,
    vote_average REAL,
    added_at INTEGER NOT NULL,
    status TEXT,                                -- null | watching | watched
    status_at INTEGER,
    CHECK (key = list_id || '/' || media_type || ':' || tmdb_id)
  ) WITHOUT ROWID;
  CREATE INDEX list_items_by_title ON list_items (media_type, tmdb_id);
  CREATE INDEX list_items_by_list ON list_items (list_id);

  CREATE TABLE watched_episodes (
    show_id INTEGER NOT NULL,
    season INTEGER NOT NULL,                    -- 0 is the specials
    episode INTEGER NOT NULL,
    watched_at INTEGER NOT NULL,                -- 0: not known
    trakt TEXT,                                 -- see OnTrakt
    PRIMARY KEY (show_id, season, episode)
  ) WITHOUT ROWID;

  CREATE TABLE watched_movies (
    tmdb_id INTEGER PRIMARY KEY,
    watched_at INTEGER NOT NULL,
    trakt TEXT
  );

  -- Saved titles give release alerts. A row means: not this one.
  CREATE TABLE muted_titles (
    media_type TEXT NOT NULL,
    tmdb_id INTEGER NOT NULL,
    muted_at INTEGER NOT NULL,
    PRIMARY KEY (media_type, tmdb_id)
  ) WITHOUT ROWID;

  CREATE TABLE settings (
    phone TEXT PRIMARY KEY,                     -- '' for all phones, or the id of the one it is for
    appearance TEXT NOT NULL,
    dynamic_color INTEGER NOT NULL,
    accent TEXT NOT NULL,
    region TEXT,
    share_text TEXT
  ) WITHOUT ROWID;

  CREATE TABLE catalogue_titles (
    media_type TEXT NOT NULL,
    tmdb_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    poster_path TEXT,
    backdrop_path TEXT,
    vote_average REAL,
    status TEXT,
    first_date TEXT,
    theatrical_date TEXT,
    theatrical_country TEXT,
    digital_date TEXT,
    digital_country TEXT,
    region TEXT NOT NULL,
    refreshed_at INTEGER NOT NULL,
    refresh_after INTEGER NOT NULL,
    PRIMARY KEY (media_type, tmdb_id)
  ) WITHOUT ROWID;

  CREATE TABLE catalogue_seasons (
    show_id INTEGER NOT NULL,
    season INTEGER NOT NULL,
    name TEXT NOT NULL,
    episode_count INTEGER NOT NULL,
    air_date TEXT,
    is_loaded INTEGER NOT NULL,
    episodes TEXT NOT NULL,                     -- JSON
    PRIMARY KEY (show_id, season)
  );
  `,
];

/**
 * What goes to our server, once there are accounts. What was watched goes to Trakt instead, and the
 * rest stays on this phone.
 */
export const SYNCED = { lists: {}, list_items: {} } as const;

/**
 * What Trakt knows of something you watched.
 * - null: nothing yet, so it is still to be sent. It waits as long as it has to.
 * - `sent`: sent to Trakt, but not seen there yet. Trakt may not have that episode.
 * - `seen`: it was in the history on Trakt. When it is gone there later, it goes here too.
 * - `removed`: no longer watched, and still to be removed on Trakt. Reads leave it out.
 */
export type OnTrakt = "sent" | "seen" | "removed" | null;

export interface ListRow {
  id: string;
  /** Null: the default list, never renamed. */
  name: string | null;
  /** Who can see it, once lists leave the phone. */
  visibility: "private" | "friends" | "public";
  /** Whether they also see what you have watched. */
  show_status: boolean;
  created_at: number;
}

export type ItemStatus = "watching" | "watched" | null;

export interface ItemRow {
  /** See `watchlistKey`. */
  key: string;
  list_id: string;
  media_type: MediaType;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string | null;
  vote_average: number | null;
  added_at: number;
  /** How far you are with it, for your other phones and friends. Follows from what was watched, see `list-status.ts`. */
  status: ItemStatus;
  status_at: number | null;
}

export interface EpisodeRow {
  show_id: number;
  season: number;
  episode: number;
  watched_at: number;
  trakt: OnTrakt;
}

export interface MovieRow {
  tmdb_id: number;
  watched_at: number;
  trakt: OnTrakt;
}

export interface MutedRow {
  media_type: MediaType;
  tmdb_id: number;
  muted_at: number;
}

export interface SettingsRow {
  /** The id a phone gave itself when it stopped sharing its settings. Empty: for all phones. */
  phone: string;
  appearance: "system" | "light" | "dark";
  /** The colours of the wallpaper, on phones that have them. Wins over the accent. */
  dynamic_color: boolean;
  /** Any text: an older app can meet an accent it doesn't know. */
  accent: string;
  /** Whose release dates to show, such as KE. Null: the country the phone is set to. */
  region: string | null;
  /** The text beside a shared picture, with {title}, {year} and {description}. Null: Cinq's own. */
  share_text: string | null;
}

/** What TMDB says about a title. */
export interface CatalogueTitle {
  media_type: MediaType;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number | null;
  /** As TMDB writes it: "Returning Series", "Ended", "Post Production"… */
  status: string | null;
  /** A movie's first release anywhere, a show's first episode. */
  first_date: string | null;
  /** Movies only. The country is the one the date is for. */
  theatrical_date: string | null;
  theatrical_country: string | null;
  digital_date: string | null;
  digital_country: string | null;
  /** The country these dates were looked up for. */
  region: string;
  refreshed_at: number;
  /** From this time on, ask TMDB again. */
  refresh_after: number;
}

/** A season with its episodes. Written only when something in it changed. */
export interface CatalogueSeason {
  show_id: number;
  /** 0 is the specials. */
  season: number;
  name: string;
  episode_count: number;
  air_date: string | null;
  /** False until its episodes are here. */
  is_loaded: boolean;
  episodes: { episode: number; name: string; air_date: string | null; runtime: number | null }[];
}

export interface TableRows {
  lists: ListRow;
  list_items: ItemRow;
  watched_episodes: EpisodeRow;
  watched_movies: MovieRow;
  muted_titles: MutedRow;
  settings: SettingsRow;
  catalogue_titles: CatalogueTitle;
  catalogue_seasons: CatalogueSeason;
}
export type TableName = keyof TableRows;

interface Table<Row> {
  columns: readonly (keyof Row & string)[];
  /** The primary key. */
  key: readonly (keyof Row & string)[];
  /** For tables with thousands of rows: after a change only the rows with this value are read again. */
  part?: keyof Row & string;
  /** Columns that SQLite keeps as a number or as text. */
  booleans?: readonly (keyof Row & string)[];
  json?: readonly (keyof Row & string)[];
}

export const TABLES: { readonly [Name in TableName]: Table<TableRows[Name]> } = {
  lists: { columns: ["id", "name", "visibility", "show_status", "created_at"], key: ["id"], booleans: ["show_status"] },
  list_items: {
    columns: [
      "key",
      "list_id",
      "media_type",
      "tmdb_id",
      "title",
      "poster_path",
      "backdrop_path",
      "release_date",
      "vote_average",
      "added_at",
      "status",
      "status_at",
    ],
    key: ["key"],
  },
  watched_episodes: {
    columns: ["show_id", "season", "episode", "watched_at", "trakt"],
    key: ["show_id", "season", "episode"],
    part: "show_id",
  },
  watched_movies: { columns: ["tmdb_id", "watched_at", "trakt"], key: ["tmdb_id"] },
  muted_titles: { columns: ["media_type", "tmdb_id", "muted_at"], key: ["media_type", "tmdb_id"] },
  settings: {
    columns: ["phone", "appearance", "dynamic_color", "accent", "region", "share_text"],
    key: ["phone"],
    booleans: ["dynamic_color"],
  },
  catalogue_titles: {
    columns: [
      "media_type",
      "tmdb_id",
      "title",
      "poster_path",
      "backdrop_path",
      "vote_average",
      "status",
      "first_date",
      "theatrical_date",
      "theatrical_country",
      "digital_date",
      "digital_country",
      "region",
      "refreshed_at",
      "refresh_after",
    ],
    key: ["media_type", "tmdb_id"],
  },
  catalogue_seasons: {
    columns: ["show_id", "season", "name", "episode_count", "air_date", "is_loaded", "episodes"],
    key: ["show_id", "season"],
    part: "show_id",
    booleans: ["is_loaded"],
    json: ["episodes"],
  },
};

/** A row as SQLite gives it, in the shape the app uses. */
export function decodeRow<Name extends TableName>(name: Name, raw: Record<string, unknown>): TableRows[Name] {
  const { booleans = [], json = [] } = TABLES[name];
  for (const column of booleans) raw[column] = raw[column] === 1;
  for (const column of json) raw[column] = JSON.parse(raw[column] as string);
  return raw as unknown as TableRows[Name];
}

/** The other way round. JSON columns become text within the JSON that `insert` sends. */
export function encodeRow<Name extends TableName>(name: Name, row: TableRows[Name]): Record<string, unknown> {
  const raw: Record<string, unknown> = { ...row };
  for (const column of TABLES[name].json ?? []) raw[column] = JSON.stringify(raw[column]);
  return raw;
}

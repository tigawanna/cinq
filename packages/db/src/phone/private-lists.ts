import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Lists that only live on this phone, in `cinq-lists.sqlite`.
 *
 * Property names equal column names on purpose: a row from raw SQL, from Drizzle
 * and from an export file then all look the same.
 */
export const watchlists = sqliteTable("watchlists", {
  id: text().primaryKey(),
  name: text().notNull(),
  /** Milliseconds since epoch, like every time in here. */
  created_at: integer().notNull(),
});

/**
 * `list_id` has no foreign key: the default list only gets a row once it is renamed.
 */
export const watchlistItems = sqliteTable(
  "watchlist_items",
  {
    /** `${list_id}/${media_type}:${id}` */
    key: text().primaryKey(),
    list_id: text().notNull(),
    /** TMDB id. A movie and a show can have the same one. */
    id: integer().notNull(),
    media_type: text({ enum: ["movie", "tv"] }).notNull(),
    title: text().notNull(),
    poster_path: text(),
    backdrop_path: text(),
    release_date: text(),
    vote_average: real(),
    added_at: integer().notNull(),
  },
  (table) => [index("watchlist_items_by_list").on(table.list_id, table.added_at)],
);

/*
 * What the user did with a title, whichever lists it is in. One row per fact, and a key
 * made from what it is about, so that two phones or an import can't make a second one.
 */

/** A row means: watched. */
export const watchedEpisodes = sqliteTable(
  "watched_episodes",
  {
    /** `tv:${show_id}:s${season}:e${episode}` */
    key: text().primaryKey(),
    show_id: integer().notNull(),
    season: integer().notNull(),
    episode: integer().notNull(),
    watched_at: integer().notNull(),
  },
  (table) => [index("watched_episodes_by_show").on(table.show_id, table.season, table.episode)],
);

/** A row means: watched. */
export const watchedMovies = sqliteTable("watched_movies", {
  /** `movie:${id}` */
  key: text().primaryKey(),
  id: integer().notNull(),
  watched_at: integer().notNull(),
});

/** Saved titles give release alerts. A row means: not this one. */
export const mutedTitles = sqliteTable("muted_titles", {
  /** `${media_type}:${id}` */
  key: text().primaryKey(),
  id: integer().notNull(),
  media_type: text({ enum: ["movie", "tv"] }).notNull(),
  muted_at: integer().notNull(),
});

/*
 * What TMDB says about titles, kept so that progress works offline. Never synced:
 * every phone can fetch it again. Dates are calendar dates, YYYY-MM-DD.
 */

export const catalogueTitles = sqliteTable("catalogue_titles", {
  /** `${media_type}:${id}` */
  key: text().primaryKey(),
  id: integer().notNull(),
  media_type: text({ enum: ["movie", "tv"] }).notNull(),
  title: text().notNull(),
  poster_path: text(),
  backdrop_path: text(),
  vote_average: real(),
  /** As TMDB writes it: "Returning Series", "Ended", "Post Production"… */
  status: text(),
  /** A movie's first release anywhere, a show's first episode. */
  first_date: text(),
  /** Movies only. The country is the one the date is for. */
  theatrical_date: text(),
  theatrical_country: text(),
  digital_date: text(),
  digital_country: text(),
  /** The country these dates were looked up for. */
  region: text().notNull(),
  refreshed_at: integer().notNull(),
  /** From this time on, ask TMDB again. */
  refresh_after: integer().notNull(),
});

export const catalogueSeasons = sqliteTable(
  "catalogue_seasons",
  {
    /** `tv:${show_id}:s${season}` */
    key: text().primaryKey(),
    show_id: integer().notNull(),
    /** 0 is the specials. */
    season: integer().notNull(),
    name: text().notNull(),
    episode_count: integer().notNull(),
    air_date: text(),
    /** Null until its episodes are here. */
    loaded_at: integer(),
  },
  (table) => [index("catalogue_seasons_by_show").on(table.show_id, table.season)],
);

export const catalogueEpisodes = sqliteTable(
  "catalogue_episodes",
  {
    /** The same key as in `watched_episodes`. */
    key: text().primaryKey(),
    show_id: integer().notNull(),
    season: integer().notNull(),
    episode: integer().notNull(),
    name: text().notNull(),
    air_date: text(),
    runtime: integer(),
  },
  (table) => [
    index("catalogue_episodes_by_show").on(table.show_id, table.season, table.episode),
    index("catalogue_episodes_by_date").on(table.air_date),
  ],
);

/** The alerts this phone has planned or shown. Not synced: every phone gives its own. */
export const plannedAlerts = sqliteTable("planned_alerts", {
  /** What it is about, such as `movie:603:digital`. Also the id of the notification. */
  id: text().primaryKey(),
  /** The date the alert is for. */
  date: text().notNull(),
  fire_at: integer().notNull(),
  title: text().notNull(),
  body: text().notNull(),
});

/** Facts about this installation. Not in the event log. */
export const deviceState = sqliteTable("device_state", {
  key: text().primaryKey(),
  value: text().notNull(),
});

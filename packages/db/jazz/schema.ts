import { schema as s } from "jazz-tools";
import { z } from "zod";

/** Dates are calendar dates, YYYY-MM-DD. */
const episodes = z.array(
  z.object({
    episode: z.number(),
    name: z.string(),
    air_date: z.string().nullable(),
    runtime: z.number().nullable(),
  }),
);

/**
 * Everything Cinq keeps: what the user did, and what TMDB said about it so that progress and the
 * calendar work offline. Jazz stores it, syncs it and checks who may read and write it.
 *
 * After a change: `pnpm --filter @cinq/db jazz:generate`, and commit what it writes.
 */
export const schema = s.defineSchema({
  watchlists: s.table(
    {
      /** The id the phone uses. The default list is `watchlist` for everyone. */
      key: s.string(),
      /** Null: the default list, never renamed. */
      name: s.string().optional(),
      visibility: s.enum("private", "public").default("private"),
      created_at: s.timestamp(),
    },
    {
      items: s.reverse("watchlist_items", "list"),
      members: s.reverse("list_members", "list"),
    },
  ),

  /** Who else is in a list. The owner is whoever created the list and has no row. */
  list_members: s.table(
    { list_id: s.uuid(), account: s.uuid(), role: s.enum("editor", "viewer") },
    { list: s.rel("watchlists", "list_id") },
  ),

  watchlist_items: s.table(
    {
      list_id: s.uuid(),
      tmdb_id: s.int(),
      media_type: s.enum("movie", "tv"),
      title: s.string(),
      poster_path: s.string().optional(),
      backdrop_path: s.string().optional(),
      release_date: s.string().optional(),
      vote_average: s.float().optional(),
      added_at: s.timestamp(),
    },
    { list: s.rel("watchlists", "list_id") },
  ),

  watched_episodes: s.table({
    show_id: s.int(),
    season: s.int(),
    episode: s.int(),
    watched_at: s.timestamp(),
  }),

  watched_movies: s.table({
    tmdb_id: s.int(),
    watched_at: s.timestamp(),
  }),

  /** Saved titles give release alerts. A row means: not this one. */
  muted_titles: s.table({
    tmdb_id: s.int(),
    media_type: s.enum("movie", "tv"),
    muted_at: s.timestamp(),
  }),

  /** What TMDB says about a title. Written at every refresh, so only the newest version is kept. */
  catalogue_titles: s
    .table({
      tmdb_id: s.int(),
      media_type: s.enum("movie", "tv"),
      title: s.string(),
      poster_path: s.string().optional(),
      backdrop_path: s.string().optional(),
      vote_average: s.float().optional(),
      /** As TMDB writes it: "Returning Series", "Ended", "Post Production"… */
      status: s.string().optional(),
      /** A movie's first release anywhere, a show's first episode. */
      first_date: s.string().optional(),
      /** Movies only. The country is the one the date is for. */
      theatrical_date: s.string().optional(),
      theatrical_country: s.string().optional(),
      digital_date: s.string().optional(),
      digital_country: s.string().optional(),
      /** The country these dates were looked up for. */
      region: s.string(),
      refreshed_at: s.timestamp(),
      /** From this time on, ask TMDB again. */
      refresh_after: s.timestamp(),
    })
    .history("latest"),

  /** A season with its episodes. Written only when something in it changed. */
  catalogue_seasons: s.table({
    show_id: s.int(),
    /** 0 is the specials. */
    season: s.int(),
    name: s.string(),
    episode_count: s.int(),
    air_date: s.string().optional(),
    /** False until its episodes are here. */
    is_loaded: s.boolean(),
    episodes: s.json(episodes),
  }),
});

const { definePermissions, session, exists, anyOf, allowedTo } = schema;

const mine = { $createdBy: session.user };
const isMember = (list_id: s.Uuid) => exists.list_members({ list_id, account: session.user });
const isEditor = (list_id: s.Uuid) =>
  exists.list_members({ list_id, account: session.user, role: "editor" });

/** Only its owner can see or change it. */
const onlyMine = { read: mine, insert: true, update: mine, delete: mine } as const;

export const permissions = definePermissions({
  watchlists: {
    read: (list) => anyOf(mine, { visibility: "public" }, isMember(list.id)),
    insert: true,
    update: mine,
    delete: mine,
  },
  list_members: {
    read: (member) => anyOf({ account: session.user }, member.list.where(mine)),
    insert: (member) => member.list.where(mine),
    update: (member) => member.list.where(mine),
    // The owner removes anyone, and everyone can leave.
    delete: (member) => anyOf({ account: session.user }, member.list.where(mine)),
  },
  watchlist_items: {
    read: (item) => allowedTo.read(item.list),
    insert: (item) => anyOf(item.list.where(mine), isEditor(item.list_id)),
    update: (item) => anyOf(item.list.where(mine), isEditor(item.list_id)),
    delete: (item) => anyOf(item.list.where(mine), isEditor(item.list_id)),
  },
  watched_episodes: onlyMine,
  watched_movies: onlyMine,
  muted_titles: onlyMine,
  catalogue_titles: onlyMine,
  catalogue_seasons: onlyMine,
});

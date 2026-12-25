import { schema as s, migration as m } from "jazz-tools";

export default m.defineMigration({
  migrate: {
    watched_episodes: {
      trakt: m.add.enum("sent", "seen", "removed", { default: null }),
    },

    watched_movies: {
      trakt: m.add.enum("sent", "seen", "removed", { default: null }),
    },
  },
  fromHash: "087c5290d3bf",
  toHash: "6e188d410345",
  from: {
    watched_episodes: s.table(
      {
        show_id: s.int(),
        season: s.int(),
        episode: s.int(),
        watched_at: s.timestamp(),
      },
      {},
    ),
    watched_movies: s.table(
      {
        tmdb_id: s.int(),
        watched_at: s.timestamp(),
      },
      {},
    ),
  },
  to: {
    watched_episodes: s.table(
      {
        show_id: s.int(),
        season: s.int(),
        episode: s.int(),
        watched_at: s.timestamp(),
        trakt: s.enum("sent", "seen", "removed").optional(),
      },
      {},
    ),
    watched_movies: s.table(
      {
        tmdb_id: s.int(),
        watched_at: s.timestamp(),
        trakt: s.enum("sent", "seen", "removed").optional(),
      },
      {},
    ),
  },
});

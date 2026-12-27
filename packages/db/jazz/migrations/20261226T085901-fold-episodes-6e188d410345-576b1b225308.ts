import { schema as s, migration as m } from "jazz-tools";

export default m.defineMigration({
  createTables: {
    watched_seasons: true,
  },
  fromHash: "6e188d410345",
  toHash: "576b1b225308",
  from: {},
  to: {
    watched_seasons: s
      .table(
        {
          show_id: s.int(),
          season: s.int(),
          episodes: s.array(s.int()),
          watched_at: s.array(s.timestamp()),
          trakt_sent: s.array(s.int()),
          trakt_seen: s.array(s.int()),
          trakt_removed: s.array(s.int()),
        },
        {},
      )
      .history("latest"),
  },
});

# The phone's own data: `event-sourced-sqlite`

The app has ordinary SQLite tables, read and written with Drizzle. The package adds triggers that
record every write to a synced table as an event, so it can be sent to a server later. It does not
own tables, queries or indexes.

```
open-database.ts      opens a file: Drizzle, migrations, event log, live reads
database.ts           the file `cinq-lists.sqlite`: private lists, what was watched, TMDB's dates. Never syncs today
watchlist-rows.ts     every read and write of the private lists. Plain functions, no React
saved-titles-store.ts which lists hold a title, in memory, for the bookmark on every poster
queries.tsx           hooks over live reads
watchlist-queries.ts  what screens import: hooks and mutations
progress/             what was watched, the copy of TMDB's episodes and dates, and what comes next
alerts/               plans the notifications, and checks for new dates in the background
shared-lists/         the same for shared lists, with sync. No screen uses it yet
```

The tables are in `packages/db/src/phone`. The package's own README is in
`node_modules/event-sourced-sqlite`.

## Add or change a table

1. Edit `packages/db/src/phone/private-lists.ts`. Declare the indexes your queries need there.
2. Run `pnpm --filter @cinq/db db:generate`. Commit the SQL and the generated `.migrations.ts`.
3. If the table holds the user's own data, add it to `syncedTables({ ... })` in `database.ts`.

Never edit a migration that has reached a phone. Do not run migrations yourself: `openAppDatabase`
runs them with the triggers out of the way, which SQLite needs.

### Synced or not?

| Data                                                      | Synced table? |
| --------------------------------------------------------- | ------------- |
| What the user did: saved, watched, rated, reminder wanted | Yes           |
| What TMDB or Trakt says: episodes, air dates, posters     | **No**        |
| Facts about this phone: last refresh, notification ids    | No            |

Catalogue data can be fetched again and is the same for everyone. In a synced table, every refresh
would record an event per changed row. The private lists do not sync yet, so their events are never
sent or pruned: they only add up.

### Keys

- One key column per table. No automatic integer keys: two phones would pick the same one.
- Build the key from what the row is about, as `watchlist_items` does. A watched episode is
  `tv:1399:s1:e3`. Marking it twice, on two phones or through an import, is then one row.
- One row per fact. A row per watched episode survives edits from two phones. A list of episodes or a
  counter in one row does not: the later edit replaces the earlier one.
- Avoid other `UNIQUE` columns in synced tables. Two offline phones can each make a row that is fine
  alone and clashes with the other.

## Write

```ts
await events.transaction(() => {
  db.insert(watchedEpisodes).values(rows).onConflictDoNothing().run();
});
```

- Always use `events.transaction`. It saves the rows and their events together, and tells the screens.
- The callback is synchronous. Fetch first, then write. Do not `await` or call `db.transaction` inside.
- Drizzle needs `.run()`. Without it nothing happens.
- Marking a season is one transaction with one insert of many rows, not a loop of transactions. Split
  very large inserts: SQLite takes 32,766 values per statement (see `insert-missing.ts`).
- Use `onConflictDoUpdate`, never `INSERT OR REPLACE`.
- After a write outside `events.transaction`, call `events.announceWrites()`, or screens stay as they
  were.

## Read

```ts
const upNext = useMemo(() => db.live(["watched_episodes", "watchlist_items"], () => readUpNext(db)), [db]);
const rows = useLiveRead(upNext);
```

- Filter, sort, join, count and limit in SQL. Do not load a table and filter it in JavaScript.
- `live` reads again only after a commit that changed one of the named tables. Use SQL table names.
- `live` only hears about **synced** tables. After writing to a catalogue table, call `announceTables`.
- Reads are synchronous and block the app, so keep them on an index. Check with `EXPLAIN QUERY PLAN`.
- For something shown on every poster, keep a small store like `saved-titles-store.ts`. Do not run a
  query per poster.

## Shows, movies and their dates

- `refreshCatalogue` asks TMDB only for saved titles that are due (`refresh_after`), and only for the seasons
  that can still change. It runs when the app opens, after saving a title, on pull-to-refresh and in the background.
- Dates are text, `YYYY-MM-DD`, and compared as text. "Today" is always passed in, from `localToday()` or `useToday()`.
- Nothing assumes a release pattern. Episodes with the same date are grouped in SQL.
- A movie's state is worked out when it is read, so it is right on the day itself, also offline.
- `planAlerts` compares what should be planned with `planned_alerts` and tells the system only the differences.
  Shown alerts stay in that table for 90 days, so that none comes twice.
- Some phones hold alerts back while the app is closed, so their text names the day and never says "today".
  See "Alerts while the app is closed" in `PLAN.md`.
- Android runs every background task of the app at the interval of the one registered last. See
  `alerts/background-refresh.ts` before adding another task.

## Sync

Nothing in `cinq-lists.sqlite` leaves the phone. When it should, pass `sync` when opening it and use
the slots in `shared-lists/sync-slots.ts`. Do not add timers: every phone syncs at the same moments so
that the server can sleep in between.

Two rules for the transport, both learned the hard way (`shared-lists/transport.ts`): pass on only
the HTTP status 413, because the package gives up on an edit after 8 errors that have a status, and
keep `pushBatchSize` at 10.

## Test

- `test/watchlist-sqlite.test.ts` runs the real code on Node's SQLite through `fake-expo-sqlite.ts`.
- `cinq://sync-check` runs it on a phone. See "On a phone" in `apps/api/README.md`.
- Measure on a phone in a release build. A laptop hides slow queries.

On an Infinix X6531 with 10,000 saved titles: opening took 33 ms, a bookmark 6 ms, all list summaries
3 ms, and a list of 500 titles 43 ms.

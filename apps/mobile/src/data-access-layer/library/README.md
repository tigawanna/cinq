# The user's library

Everything Cinq keeps on the phone is in **SQLite** (`expo-sqlite` with `event-sourced-sqlite`): what the user did (lists, titles, watched, muted) and
what TMDB said about those titles. There is no other store and no copy. The model, and what comes next, is in
[DATA-MODEL.md](../../../../../DATA-MODEL.md).

Nothing leaves the phone, except what was watched, to people's own Trakt, and the lists of who signs in, to our server.
No build offers signing in yet.

```
database/             tables.ts (the schema and its migrations), database.ts (reading, and one write at a time),
                      collections.ts (each table as a TanStack DB collection), open-library.ts
sync/                 the connection between the lists and our server
account/              when to sync and what to do with the result (sync-lists.ts, queries.tsx), signing out, deleting an account
settings/             theme, accent and country
provider.tsx          opens the library and reads everything: `useLibrary` to read, `useLibraryDb` to write
library.ts            rows to the shape the app reads (`Library`), and `readLibrary` for outside React
lists.ts              what a list and a title in it are. No SQLite, no React
watchlist-rows.ts     every write to the lists
watchlist-queries.ts  what screens import: hooks and mutations
saved-titles.ts       which lists hold a title, for the bookmark on every poster
backup/               the export file
trakt/                the connection to Trakt, importing from it or from its ZIP, and keeping what was watched in sync
progress/             what was watched, TMDB's episodes and dates, and what comes next. tracked.ts is for the Tracked tab,
                      following.ts says which shows outside the lists still matter
alerts/               plans the notifications, and checks for new dates in the background
```

## Read

```ts
const library = useLibrary();
const shows = useMemo(() => readShowProgress(library, today), [library, today]);
```

- `LibraryProvider` holds everything, so a screen never waits. Write a plain function over `Library` and put it in
  `useMemo`. Don't add a query per row or per poster.
- Each table is mapped on its own, so `items` is the same array until a list changes. Use that in dependencies.
- For rows that `Library` leaves out, use `useLiveQuery` on a table from `useLibraryCollections`, as `TraktSync` does.

## Write

```ts
await db.write(async (tx) => {
  await tx.run("lists", "UPDATE lists SET name = ? WHERE id = ?", [name, id]);
  await tx.run("list_items", "DELETE FROM list_items WHERE list_id = ?", [id]);
});
```

- `db.write` is one transaction: all of it is stored, or nothing. Use `tx` for everything inside it.
- It runs one at a time. Never call it inside another `write`: it would wait forever.
- The first argument names the table, and that is how screens know what to read again. So one call writes to one table.
- `insert` sends any number of rows as one statement and keeps what is there. `put` replaces it.
- Every change to `lists` and `list_items` is recorded by triggers, for our server. So just write, and change only what
  differs: each row you touch is sent.
- The status of a title in a list follows from what was watched, see `progress/list-status.ts`. Never set it yourself.
- Never write to a collection. It only shows what is in the table.
- Tick and untick only with `progress/ticks.ts`. What Trakt has must be removed there too, so that row stays, as `removed`,
  until the next sync. Ticked again before that, it is not sent again: Trakt would count it twice.
- The default list is a list like any other, and can be deleted. It only shows up by itself while there is no other list.
  A title only goes into a list when the user puts it there: ticking and Trakt never do that.
- Mutations that only write to the phone use `onDevice`: they run offline, and one after the other.

## Add or change a table

1. Add a migration at the end of `MIGRATIONS` in `database/tables.ts`. Never change one that was in a build. Should it
   sync? Then it needs one key column and a place in `SYNCED`, and the server has to know it.
2. Change its row type and its entry in `TABLES`, in the same file. A column that isn't in there isn't stored.
3. Add a new table to `database/collections.ts`, to `Library`, and to `library.ts` and `provider.tsx`.
4. If it holds something the user did, add it to `backup/format.ts` and `mergeLibrary`.

## Shows, movies and their dates

- `refreshCatalogue` asks TMDB only for titles in a list or watched that are due (`refresh_after`), and only for the seasons
  that can still change. Episodes are only kept for shows in a list and shows you are in the middle of (`needsEpisodes`). It runs when the app opens, after saving a title, on pull-to-refresh and in the background.
- A title that came from Trakt is only a name until TMDB was asked: `refreshed_at` is 0. `Library.names` has those,
  `Library.titles` doesn't.
- A season is one row with its episodes, and is only written when something in it changed.
- Dates are text, `YYYY-MM-DD`, and compared as text. "Today" is always passed in, from `localToday()` or `useToday()`.
- Nothing assumes a release pattern. Episodes with the same date are grouped when they are read.
- A movie's state is worked out when it is read, so it is right on the day itself, also offline.
- `planAlerts` compares what should be planned with what was planned before, and tells the system only the differences.
  Shown alerts are remembered for 90 days, so that none comes twice.
- Some phones hold alerts back while the app is closed, so their text names the day and never says "today".
  See "Alerts while the app is closed" in `PLAN.md`.
- Android runs every background task of the app at the interval of the one registered last. Remember that before adding
  another one next to `alerts/background-refresh.ts`.

## Test

- `test/fake-sqlite.ts` is expo-sqlite over Node's own SQLite, with a real file. Tests run the real code.
- `test/sync` runs several phones against the real server on this computer. See "What the simulation showed" in `DATA-MODEL.md`.
- Node can't show how fast it is on a phone, or that the native part works. Check that on a phone.

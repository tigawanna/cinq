# The user's library

Everything Cinq keeps on the phone is in **Jazz**: what the user did (lists, titles, watched, muted) and what TMDB said
about those titles. There is no other store and no copy. The tables and the rules about who may do what are in
`packages/db/jazz/schema.ts`. Why Jazz: "Move to Jazz" in `PLAN.md`.

Without an account nothing leaves the phone. Signed in, the same tables sync with the server in `apps/api`.

```
jazz.ts               which Jazz session is open: the one of this phone, or the one of an account
account/              signing in, signing out and deleting an account, as far as the data goes
settings/             theme, accent and country, shared by your phones or for this phone alone
provider.tsx          reads everything with `useAll`: `useLibrary` to read, `useLibraryDb` to write
library.ts            Jazz rows to the shape the app reads (`Library`), and `readLibrary` for outside React
lists.ts              what a list and a title in it are. No Jazz, no React
watchlist-rows.ts     every write to the lists
watchlist-queries.ts  what screens import: hooks and mutations
saved-titles.ts       which lists hold a title, for the bookmark on every poster
backup/               the export file
trakt/                the connection to Trakt, importing from it or from its ZIP, and keeping what was watched in sync
progress/             what was watched (one row per season), TMDB's episodes and dates, and what comes next
alerts/               plans the notifications, and checks for new dates in the background
```

## Read

```ts
const library = useLibrary();
const shows = useMemo(() => readShowProgress(library, today), [library, today]);
```

- `LibraryProvider` holds everything, so a screen never waits. Write a plain function over `Library` and put it in
  `useMemo`. Don't add a `useAll` per row or per poster.
- Each table is mapped on its own, so `items` is the same array until a list changes. Use that in dependencies.
- Data of other people (shared and public lists, later) doesn't belong in here. Use `useAll` on the screen that shows it.

## Write

```ts
await write(db, async (tx) => {
  const rows = await tx.all(app.watched_movies.where({ tmdb_id: id }));
  if (rows.length === 0) tx.insert(app.watched_movies, { tmdb_id: id, watched_at: new Date() });
});
```

- `write` is `db.transaction` and waits until it is stored. Use `tx` for everything inside it. Fetch first, then write.
- More than about 50 rows: use `writeInParts`. One large transaction freezes the app on a phone, and Node doesn't show it.
- Read before you add. Two phones can still add the same thing while they are apart, so read **all** rows for it, delete
  all of them when it goes, and let `library.ts` show them as one.
- `write` runs one at a time. Never call it inside another `write`: it would wait forever.
- One row per fact, because changes from two phones to one row replace each other. Watched episodes are the exception: one
  row per season, with the episode numbers in an array. Why, and what it costs: "Decisions" in `PLAN.md`.
- Change watched episodes only with `changeSeason` (`progress/season-rows.ts`). It reads the season again, joins double rows, and
  takes the rows of older versions along. An episode that Trakt has must be removed there too, and stays in `trakt_removed`
  until then. Movies still have a row each, which is marked the same way.
- The default list is a list like any other, and can be deleted. It only shows up by itself while there is no other list.
  Use `pickList` for a title that has to go somewhere without the user choosing.
- Mutations that only write to Jazz use `onDevice`: they run offline, and one after the other.
- Jazz's `s.int()` has 32 bits. Times are `s.timestamp()`. A JSON column is replaced as a whole.
- What only this phone needs, such as which alerts it planned, goes in AsyncStorage: Jazz will sync.

## Add or change a table

1. Edit `packages/db/jazz/schema.ts`, **with permissions**, and test those in `jazz-permissions.test.ts`.
2. Run `pnpm --filter @cinq/db jazz:migrate <name>` and then `pnpm --filter @cinq/db jazz:generate`, and commit what they
   write. Phones have data in the old shape, so never skip the migration.
3. Add it to `Library`, in `library.ts` and `provider.tsx`.
4. If it holds something the user did, add it to `backup/format.ts` and `mergeLibrary`.
5. Add it to `OWN_TABLES` in `account/move.ts`, and to `apps/api/src/routes/account.ts`, which deletes accounts.

## Shows, movies and their dates

- `refreshCatalogue` asks TMDB only for saved titles that are due (`refresh_after`), and only for the seasons
  that can still change. It runs when the app opens, after saving a title, on pull-to-refresh and in the background.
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

- `test/fake-jazz.ts` opens a real Jazz in memory, with or without a test server. Tests run the real code.
- Jazz needs real timers. In a test, fake only `Date`: `vi.useFakeTimers({ toFake: ["Date"] })`.
- Node can't show that Jazz keeps its data after a restart. Check that on a phone.

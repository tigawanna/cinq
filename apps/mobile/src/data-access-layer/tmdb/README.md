# TMDB data access: TanStack DB with query-driven sync

All TMDB reads in the app go through this folder. Components call the hooks in
`live-queries.ts` (or the `query-options.ts` helpers). They never touch a
collection's state or call the API directly.

```
api.ts            the requests, sent through ./sources
sources.ts        who answers: the Cinq API or TMDB directly; errors become ApiError
paging.ts         pure helpers: subset window (rank) -> TMDB page numbers
collections.ts    the on-demand collections, created once at module scope
live-queries.ts   useDiscoverFeed / useTitleDetails / useRecommendations
query-options.ts  plain TanStack Query reads: genres, search
preview.ts        what a list already knows about a title, without fetching
prefetch.ts       loads details before the title is opened
```

## Where the data comes from

`@cinq/tmdb` (packages/tmdb) owns the types and the TMDB client. Its `TmdbApi`
interface has two implementations in `sources.ts`, picked per request from
`useDataSource` (Settings > Movie data):

- **server**: the same operations over `/v1/tmdb/*`, via `../api/client.ts`. The default when the build has
  `EXPO_PUBLIC_API_URL`.
- **device**: the SDK client, with the user's own key from SecureStore. The default, and the only one, without it.

Both return the same shapes, so query keys and cached rows are shared. Changing
the source or key bumps `revision`, which makes a visible `ErrorScreen` retry.

With no key on the device source there is nothing to ask, so screens check
`useCatalogueAccess()` before mounting a query and show `TmdbSetupScreen`
instead. A missing key is a setup step, not a failed request.

## Why on-demand (query-driven) sync

Every collection is `queryCollectionOptions({ syncMode: "on-demand" })`. A
collection starts empty. When a live query mounts, TanStack DB works out which
subset that query needs and calls `queryFn` with it in
`ctx.meta.loadSubsetOptions` (`where`, `orderBy`, `limit`, `offset`, `cursor`).
`queryFn` translates that subset into API params and returns exactly those
rows.

The data a screen needs is therefore loaded **because that screen asked for
it**, not because some other component happened to fetch it first. The old
app's bug ("the collection was sometimes not held in memory when others tried
to access it") came from components reading a collection imperatively and
assuming someone else had already filled it. That can't happen here.

### Discover (`discoverCollections.movie` / `.tv`)

```ts
q.from({ item: discoverCollections[type] })
  .where(({ item }) => and(eq(item.sort_by, ...), eq(item.with_genres, ...),
                            eq(item.with_original_language, ...), eq(item.vote_count_gte, ...)))
  .orderBy(({ item }) => item.rank, "asc")          // useLiveInfiniteQuery, pageSize 20
```

- **`where` becomes the API params.** Each `eq` on a feed field is read back
  with `parseLoadSubsetOptions` and turned into `sort_by`, `with_genres`,
  `with_original_language` and `vote_count.gte` for `GET /v1/tmdb/discover/:type`.
  `queryFn` stamps the same values onto every returned row, so the local
  filter matches them.
- **`rank` carries the server's order.** TMDB sorts on the server and we must
  not re-sort locally: popularity changes between requests, and dates tie. Each
  row gets `rank = (page - 1) * 20 + index`. The live query orders by `rank`,
  and an index on `rank` (`createIndex`, BasicIndex) lets DB load page by page.
- **Window to pages (`paging.ts`).** The first load asks for
  `offset 0, limit 21` (page size plus one peek row). Each "next page" asks for
  `limit 20` after a cursor `rank > N`, sometimes with a separate `rank = N`
  tie-group request. `rankWindow()` turns any of these into an inclusive rank
  range, and `loadRankedPages()` fetches the TMDB pages that cover it, never
  more than 3 per load. Fewer rows than requested means the end of the feed,
  so `hasNextPage` becomes false.
- **Page cache.** Raw API pages are cached in Query under
  `["tmdb", "pages", ...]`, a *sibling* of the collection's row key, as the
  adapter docs require. Overlapping windows (the peek row is the next window's
  first row) then reuse one request. Pull-to-refresh invalidates that prefix
  and then calls `collection.utils.refetch()`.
- **`release` is a window, not a date.** The feed says "next year"; `releaseDates` turns that into
  `released_from` / `released_until` when a page is fetched, so a saved filter never goes stale.
- **Row key: `${feedId}|${media_type}:${id}`.** A title can be in several feeds
  (for example Latest and Popular) with different `rank` and feed fields. With
  a plain `media_type:id` key, the two feeds would overwrite each other's row.
  One collection per media type matches the API's `/tmdb/discover/:type` resource.

Verified in Node against the installed `@tanstack/db@1.0.0-rc.1.10` and
`@tanstack/query-db-collection@1.5.5` with a fake 5-page API. Growing the window
21 → 41 → … → 121 produced contiguous ranks 0..99 and stopped at the last page.

### Details (`detailsCollection`)

`where(and(eq(media_type, type), eq(id, id))).findOne()` becomes
`GET /v1/tmdb/:type/:id`. The key is `${media_type}:${id}`. A subset that doesn't
name one title loads nothing; the catalogue is never fetched in full.

The response itself is cached in Query (`titleDetailsQueryOptions`), and
`prefetchTitle()` fills that same entry early: when a finger touches a card,
and, when the phone talks to TMDB itself, for cards that stay on screen
(`prefetchVisibleTitles`). Text only, no images.

Until the details are in, the screen shows `findTitlePreview()`: the row a list
already has in memory. This is the one place that reads collection rows
directly. A live query by id would make these on-demand collections request a
discover page, and finding nothing is fine here.

### Recommendations (`recommendationsCollection`)

`where(eq(source, "movie:123")).orderBy(rank).limit(20)` becomes the first page
of `GET /v1/tmdb/:type/:id/recommendations`, ranked the same way as Discover.

### Genres and search: plain TanStack Query

Genres are a tiny static lookup and search results are throwaway, keystroke-
driven data. Neither benefits from a normalized collection, so both are
ordinary `queryOptions` / `infiniteQueryOptions` on the same `QueryClient`.

## Lifetimes: why data isn't GC'd out from under consumers

| Thing | Setting | Why |
| --- | --- | --- |
| Collections | defined once in `collections.ts`, collection `gcTime: 0` (GC disabled, set via `appLifetime()`) | App-lifetime singletons. A collection is never `cleaned-up` when the next screen subscribes. |
| Subset Query entries | `gcTime: 30 min`, `staleTime: 5 min` (details: 1 h) | Unmounting a live query (switching tab, leaving a detail) releases the subset. Coming back within 30 min rematerializes from cache with no request. |
| Live queries | hook-owned (`useLiveQuery` / `useLiveInfiniteQuery`) | They exist only while mounted, so memory stays bounded even though the collections never GC. |
| `startSync: true` | all collections | The sync session is ready before the first subscriber. Note that `collection.preload()` is a no-op in on-demand mode; to warm data, preload a *live query*. |

Note that `gcTime` inside `queryCollectionOptions({...})` is the **TanStack
Query** option. The adapter removes it from the collection config. The
collection's own GC time is therefore set on the returned options; see
`appLifetime()`.

## Errors

The API client throws `ApiError` (`code`, `status`, `retryAfter`). Query retries
only network errors and 5xx, never a 4xx, so a 429 is not retried in a loop.
Live query failures surface in the `health` tree. `errorFromHealth()` pulls
out the `ApiError`, and the screens show the error / 429 states from it. Retry
calls `liveQuery.collection.reload()`.

## Persistence

`PersistQueryClientProvider` (AsyncStorage) persists only `tmdb/discover` and
`tmdb/genres` queries, which gives an instant first paint on a cold start.
Details, search and raw pages stay in memory. Bump `buster` in
`src/lib/tanstack/query/queryclient.ts` if row shapes change.

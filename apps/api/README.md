# @cinq/api

Hono API on Cloudflare Workers that proxies TMDB for the cinq mobile app (and,
later, the web app), and keeps shared lists in sync. The TMDB key lives only in the Worker; clients never see it.

```
src/
  index.ts                  app: CORS, /v1 mount, error handlers; exports default + AppType
  contract.ts               API-only types and paths; re-exports the @cinq/tmdb types, for clients
  app-type.ts               re-exports AppType (for hono/client)
  routes/                   health.ts, tmdb.ts, shared-lists.ts
  middleware/               auth.ts (Firebase JWT), rate-limit.ts, cache.ts, errors.ts
  lib/                      env.ts (bindings), errors.ts (ApiError)
test/                       vitest (node) tests + optional live smoke test
```

TMDB access itself (client, key handling, types, response schemas) is `@cinq/tmdb` in
`packages/tmdb`; this app adds validation, auth, rate limiting, caching and the OpenAPI docs.

Clients import types with:

```ts
import type { DiscoverResponse, MovieResult } from "@cinq/api/contract";
import type { AppType } from "@cinq/api/app-type"; // for hono/client hc<AppType>()
```

## Endpoints (`/v1`, all GET)

| Route                                          | TMDB                           | Notes                                                                                                                                                                                                                            |
| ---------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/v1/health`                                   | –                              | `{ ok, service: "cinq-api", tmdbConfigured }`. Not rate limited.                                                                                                                                                                 |
| `/v1/tmdb/discover/:type`                      | `/discover/{movie,tv}`         | Latest released: `sort_by=primary_release_date.desc` / `first_air_date.desc`, `*.lte=<today UTC>`, `vote_count.gte=10`, no adult. Passthrough: `with_genres`, `with_original_language`, `sort_by` (whitelist), `vote_count.gte`. With `released_from` / `released_until` (YYYY-MM-DD) that range instead, which may be in the future, and no minimum of votes. |
| `/v1/tmdb/trending/:type?window=day\|week`     | `/trending/{type}/{window}`    | default `week`                                                                                                                                                                                                                   |
| `/v1/tmdb/search?query=&type=multi\|movie\|tv` | `/search/{type}`               | `person` results dropped for multi; 400 on empty query                                                                                                                                                                           |
| `/v1/tmdb/search/people?query=` | `/search/person` | Only id, name, photo and the titles they are known for |
| `/v1/tmdb/people/:id/filmography` | `/person/{id}/combined_credits` | Movies and shows they acted in, each once. Being themselves on TV is left out |
| `/v1/tmdb/:type/:id`                           | `/{type}/{id}`                 | `append_to_response=videos,credits,external_ids`; movies also `release_dates`                                                                                                                                                                                 |
| `/v1/tmdb/tv/:id/episodes?seasons=1,2` | `/tv/{id}` with `append_to_response=season/1,season/2` | At most 20 seasons. Only number, name, date and runtime of each episode: TMDB's own answer is mostly crew. |
| `/v1/tmdb/:type/:id/recommendations`           | `/{type}/{id}/recommendations` |                                                                                                                                                                                                                                  |
| `/v1/tmdb/genres/:type`                        | `/genre/{type}/list`           |                                                                                                                                                                                                                                  |

Common query: `page` (clamped 1..500), `language` (`en` / `en-US`), `region` (`KE`).
Paged responses keep TMDB's `{ page, results, total_pages, total_results }`, and every
item carries `media_type: "movie" | "tv"`.

Errors are always `{ error: { code, message, retryAfter? } }`:
400 `bad_request`, 401 `unauthorized`, 404 `not_found`, 429 `rate_limited` (+ `Retry-After`),
502 `upstream_error`, 503 `tmdb_not_configured` / `auth_unavailable` (Google JWKS unreachable
or `FIREBASE_PROJECT_ID` unset).

## Auth

Optional. Send `Authorization: Bearer <Firebase ID token>`.

- No header: anonymous.
- Header present and token invalid/expired: **401**. Clients should refresh the token
  (`getIdToken(true)`) and retry. We never silently downgrade to anonymous.
- Verified with `jose` against Google's securetoken JWKS (cached per isolate), RS256 only,
  `iss = https://securetoken.google.com/<FIREBASE_PROJECT_ID>`, `aud = FIREBASE_PROJECT_ID`.

Signing in only buys a higher rate limit right now.

## Rate limiting

Workers Rate Limiting bindings, configured in `wrangler.jsonc` under `ratelimits`:

| Binding             | Key                     | Default        |
| ------------------- | ----------------------- | -------------- |
| `ANON_RATE_LIMITER` | `ip:<cf-connecting-ip>` | 60 req / 60 s  |
| `USER_RATE_LIMITER` | `uid:<firebase uid>`    | 300 req / 60 s |

Change `simple.limit` (any number) or `simple.period` (10 or 60 only) and redeploy. If you
change `period`, also update `RATE_LIMIT_PERIOD_SECONDS` in `src/lib/env.ts` (used for
`Retry-After`). `namespace_id` is any integer string unique per limiter in the account.
The limits are per Cloudflare location and eventually consistent: good for abuse
protection, not for exact quotas. If a binding is missing, requests are allowed and a
warning is logged once.

Order per request: CORS → auth → rate limit → edge cache → route.

## Caching

Successful GETs go into `caches.default`, keyed by the request URL with sorted query
params (no auth, no key). `Cache-Control: public, s-maxage=300` for lists, `3600` for
details and genres. Responses carry `X-Cache: HIT|MISS`. Note: `caches.default` does
nothing on `*.workers.dev` hosts; it works on a custom domain/route.

## Shared lists

Lists that several people edit, copied to each member's phone. The plan and the reasons are in
[PLAN.md](../../PLAN.md) and [prototypes/shared-lists](../../prototypes/shared-lists/README.md).

| File                             | Does                                                   |
| -------------------------------- | ------------------------------------------------------ |
| `migrations/`                    | D1 tables                                              |
| `src/shared-lists/push.ts`       | Checks and stores edits; the token decides who made it |
| `src/shared-lists/pull.ts`       | Sends one person what changed                          |
| `src/shared-lists/membership.ts` | Invite, join, leave, remove, delete (online only)      |
| `src/shared-lists/statements.ts` | The SQL they share                                     |

All of it needs a signed-in user. Without the `DB` binding these routes answer 503 and the rest
of the API still works. A list has at most 20 people, because each edit is written once per member.

## TMDB key

`TMDB_API_KEY` is a Worker **secret**, read from `env` on every request, so rotating it is:

```sh
pnpm --filter @cinq/api exec wrangler secret put TMDB_API_KEY
```

No code change or redeploy is needed; new isolates pick up the new value immediately.

Both TMDB credential types work:

- **v4 read-access token** (a JWT, starts with `eyJ`): sent as `Authorization: Bearer ...`.
- **v3 api key** (32 hex chars): sent as the `api_key` query param.

The v4 token is preferred: it never appears in a URL. The key is never returned in a
response or error message, and upstream error bodies are not forwarded.

## Setup

```sh
pnpm install                       # from the repo root
cp apps/api/.dev.vars.example apps/api/.dev.vars   # then add TMDB_API_KEY
pnpm --filter @cinq/api db:migrate:local           # shared lists tables
pnpm --filter @cinq/api dev        # http://localhost:8787/v1/health
```

`FIREBASE_PROJECT_ID` and `CORS_ORIGINS` are plain `vars` in `wrangler.jsonc`
(not secrets). `CORS_ORIGINS` is a comma list; requests with no `Origin` (native apps)
need no CORS.

## Tests

```sh
pnpm --filter @cinq/api test            # unit/integration tests, no network
pnpm --filter @cinq/api test:live       # LIVE_TMDB=1: hits real TMDB with the key in .dev.vars
pnpm --filter @cinq/api check-types
```

Tests run with `vp test run` (vite-plus; the repo maps `vitest` to
`@voidzero-dev/vite-plus-test`, which ships no `vitest` bin) in plain Node, and call `app.request(path, init, env, ctx)` with a stubbed env, a mocked `fetch`, a
stubbed `caches.default` and stub rate limiters. We chose this over
`@cloudflare/vitest-pool-workers` because the pool is tied to specific upstream vitest
versions and does not fit the vite-plus override; the app only uses web-standard APIs, so
Node exercises the same code. Firebase tokens are signed in-test with a generated RS256 key
pair, injected via `setFirebaseKeySource()`. The shared list tests are the exception: they use a
real local D1 and real `event-sourced-sqlite` phones.

### On a phone

`cinq://sync-check` runs the app's own list and sync code against this API on an empty local D1. It
uses files of its own, so your lists are safe. Store builds don't have it.

```sh
pnpm --filter @cinq/api serve:phone     # signs its own test tokens; only this computer can reach it
adb reverse tcp:8790 tcp:8790
adb shell am start -d "cinq://sync-check?steps=lists,import,sharing,session"
```

The results are on the screen and in the server's terminal. Other steps: `until-killed` edits until you
stop the app and `verify` then compares everything; `background` leaves an edit for the background
task, and `background-result` shows whether it was sent. The app must allow plain HTTP for this.

## Deploy

```sh
cd apps/api
pnpm exec wrangler login                    # once
pnpm exec wrangler secret put TMDB_API_KEY  # paste the key
pnpm exec wrangler d1 create cinq           # once; add the database_id to wrangler.jsonc
pnpm run db:migrate:remote                  # after every new migration
pnpm run deploy
```

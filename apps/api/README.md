# @cinq/api

Cloudflare Worker with two jobs:

- **TMDB proxy** for the mobile app and, later, the web app (Hono). The TMDB key lives only in the Worker.
- **Lists and friends** for people with an account, in D1. Not deployed. The model is in [DATA-MODEL.md](../../DATA-MODEL.md).

```
src/
  index.ts                  the Hono app: CORS, /v1 mount, error handlers; exports default + AppType
  contract.ts               API-only types and paths; re-exports the @cinq/tmdb types, for clients
  app-type.ts               re-exports AppType (for hono/client)
  routes/                   health.ts, tmdb.ts, sync.ts (your own lists), lists.ts (other people's), friends.ts, account.ts
  lists/                    push.ts and pull.ts (a phone's sync), merge.ts (when phones disagree), read.ts (who may see what), rows.ts
  friends/                  invites, friends, deleting an account
  middleware/               auth.ts (Firebase JWT), signed-in.ts, rate-limit.ts, cache.ts, errors.ts
  lib/                      env.ts (bindings), errors.ts (ApiError), database.ts (D1)
migrations/                 the D1 tables
test/                       vitest (node) tests + optional live smoke test
test/server/                the real Worker on this computer, for the simulation in apps/mobile/test/sync
```

TMDB access itself (client, key handling, types, response schemas) is `@cinq/tmdb` in
`packages/tmdb`; this app adds validation, auth, rate limiting, caching and the OpenAPI docs.

Clients import types with:

```ts
import type { DiscoverResponse, MovieResult } from "@cinq/api/contract";
import type { AppType } from "@cinq/api/app-type"; // for hono/client hc<AppType>()
```

## TMDB endpoints (`/v1`, all GET)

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

For the TMDB routes signing in only buys a higher rate limit. Lists and friends need it, except a public list.

## Lists and friends

The routes are in [DATA-MODEL.md](../../DATA-MODEL.md) and at `/docs`. Keep in mind:

- `pnpm dev` makes the tables in a local D1. After changing a table, add a file in `migrations/`.
- D1 has no transaction around a read and a write. `push.ts` reads, decides, and writes in one batch that fails when
  another phone of the same person was first. Then it starts over.
- Who may see a list is decided in one place, `MAY_READ` in `lists/read.ts`.
- `seq` is for the phones of the owner, `shared_seq` for other people. A tick that a list doesn't show changes only the first:
  otherwise friends could see that something happened.
- Test it with `pnpm --filter mobile test test/sync`. `SEEDS=50` runs more of the random test, and `FIRST_SEED=306 SEEDS=1` one of them.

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
pair, injected via `setFirebaseKeySource()`.

## Deploy

There are two workers:

| Config                | Worker      | What it is                                                                       |
| --------------------- | ----------- | -------------------------------------------------------------------------------- |
| `wrangler.tmdb.jsonc` | `cinq-tmdb` | Only the TMDB proxy, what the beta uses. 0.2 MB, fits Cloudflare's free plan     |
| `wrangler.jsonc`      | `cinq-api`  | Everything, with lists and friends. Also 0.2 MB. Not deployed                    |

```sh
cd apps/api
pnpm exec wrangler login                                                          # once
pnpm run secret:tmdb   # once: sends the key in .dev.vars to Cloudflare
pnpm run deploy:tmdb
```

`cinq-api` needs a database first: `wrangler d1 create cinq`, its `database_id` in `wrangler.jsonc`, and
`wrangler d1 migrations apply cinq --remote`.

`cinq-tmdb` is at https://cinq-tmdb.denniskinuthiaw.workers.dev, which `apps/mobile/eas.json` has too. It keeps no log of requests, and the privacy policy says so: leave `invocation_logs` off.

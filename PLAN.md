# Cinq: the plan

Four phases, in this order. Sharing is **not** in the first beta. Its server and phone data layer are
built and tested, and wait in phase 4.

| Phase | What | State |
| ----- | ---- | ----- |
| 1 | The basics: lists, show progress, calendar, release dates, alerts | built, in daily use on one phone; rough edges next |
| 2 | Import from Trakt | researched |
| 3 | Rating, and passing it on | researched |
| 4 | Sharing and community | server and data layer built |

Research was done on 24 December 2026. Sources are at the end of each part.

## Start here

Where we stopped on 24 December 2026: phase 1 is on the branch `phase-1-watch-tracking`, not merged into `main` yet.
"Cinq (Preview)" on the Infinix runs that code, but its native part is from an earlier build on the laptop.

1. **Use the preview for a while** and add what feels wrong to "Rough edges" below. Fix those first.
2. **Merge the branch into `main`.**
3. **First GitHub preview build**, when Dennis asks for it: push to `preview`. How it works is under "Releases".
4. **Phase 2: import from Trakt**, starting with the downloaded file. First answer: a one-time import, or stay connected?

Phase 3 and 4 follow in that order. The hardening round in [TODO.md](TODO.md) comes after the first beta.

## Phase 1: the basics

**Goal:** open Cinq and see what to watch next, on your own phone, with no account, also offline.

- [x] Tabs: Lists, Calendar, Discover, Settings. The app opens on your lists, or on Discover while they are empty
- [x] Shows: next episode, how many are left, tick it off from the list
- [x] Inside a list: what is ready to watch, in theatres and coming up, with a tick and a button to remove a title
- [x] Calendar: every season and movie you saved under the month it starts, with "Running now", "In theatres now" or
      the dates it aired. What ended more than 90 days ago opens on request
- [x] Episodes per season on the show's page, each with its own date
- [x] A show in a list opens on its seasons, each opening to its episodes; the one you are in starts open.
  Movies open their details
- [x] Movies: announced, in theatres on a date, in theatres now, out on digital
- [x] Discover: a release filter (released, next 30 days, this year, next year, all upcoming)
- [x] Discover: search by actor, and see their movies and shows together
- [x] Alerts for saved titles, planned on the phone
- [x] Dates are checked when the app opens. A background task helps between openings, but nothing relies on it
- [x] The export file also carries what you watched

### Rough edges

What comes up while using the app. Fix these before starting phase 2, or move them to the hardening round.

- [ ] Nothing noted yet

### Before the first beta goes out

- [x] Use `event-sourced-sqlite` from npm instead of a folder on one computer
- [ ] Replace `vendor/event-sourced-sqlite-next.tgz` with the npm version once that is published
- [x] Send crash reports from preview builds
- [x] Let cloud preview builds receive `google-services.json`
- [x] Stop a tester build that has no public API address
- [x] The app works without our API: no address needed, and the server is only offered when a build knows one
- [ ] First preview build on GitHub, tried on the phone (see "Releases")
- [ ] Install the build on two phones and try phase 1. Note for each alert when it came: see "Alerts while the
      app is closed"

### Builds

Tried on 24 December 2026 from a clean copy of the project, with the locked versions, for arm64 phones only:

| Build | Result | Size |
| ----- | ------ | ---- |
| Preview APK | builds, installs, starts in about 1.5 s on the Infinix | 47.7 MB |
| Production AAB, with Firebase | builds. The same version as an APK opens on the Infinix, and Firebase starts | 40.3 MB |

Native code is 28 MB of the APK and our JavaScript 8 MB. An APK for every phone type is a lot bigger. The Play
Store sends each phone only its own part.

- `eas.json` was not valid (a channel name can't contain a colon), so every EAS build would have stopped at once. Fixed.
- `preview-arm64` built every phone type. Fixed.
- EAS has pnpm 11 and this project is locked to 10.27.0, so `eas.json` names that version.
- Preview builds from GitHub or this laptop are signed with the debug key. A phone won't update from them to an EAS
  build of the same app: export your lists in Settings, uninstall, install, import.

### Releases

Decided on 24 December 2026. EAS builds are few and have to wait their turn, so they are for the end only.

1. **Try things out: GitHub Actions.** Push to the `preview` branch. `.github/workflows/preview-apk.yml` checks the types
   and tests, then builds "Cinq (Preview)" for arm64 phones. We expect 20 to 30 minutes.
   - It runs only for that branch and only when the owner pushes. Pull requests never start it.
   - The repository is public, so anyone signed in to GitHub can download the APK for the 7 days it is kept.
   - Get it with `gh run download --name cinq-preview`, then `adb install -r cinq-preview-*.apk`. Every build has the
     same signature, so it updates the app and keeps your lists.
2. **While it builds, keep going with something else** from this plan or TODO.md, on another branch than `preview`.
   A new push to `preview` stops the build that is running.
3. **When a preview is good: EAS**, `pnpm build:store` from the same code. It makes the signed AAB for the Play Store.

EAS reads `.easignore` instead of `.gitignore`. That is how it gets `google-services.json` while git never sees it.
A new secret or build folder must be added to both files. To see what EAS would get, without building:
`eas build:inspect -p android -s archive -e production -o /tmp/cinq-upload`.

**Later, when we build features that need our server:** deploy the API, set `EXPO_PUBLIC_API_URL` on GitHub and expo.dev,
and set up signing in with Firebase, including `com.tigawanna.cinq.preview`. Until then sign-in stays hidden.

Before the Play Store:

- [ ] Declare or remove the advertising ID permission, which Firebase Analytics adds
- [ ] Remove "show over other apps" (`SYSTEM_ALERT_WINDOW`): Cinq has no use for it

### Decisions

- **There is no separate watchlist tab.** It repeated what is in the lists. A list shows where you are in each title,
  and the calendar shows dates over all lists.
- **Filters are always a bottom sheet** (`FilterSheet`), and apply as you tap them. In Discover the feed waits
  0.4 seconds, so a few quick taps are one request.
- **One actor at a time.** TMDB can only combine actors for movies: for shows it ignores `with_cast` and sends
  everything. An actor's titles come from `/person/{id}/combined_credits`. Being themselves on TV (talk shows,
  award nights) is left out.
- **Old results stay until the new ones are here**, in search and in Discover. A spinner only shows when there is
  nothing to show yet. TanStack Query has `keepPreviousData` for this; TanStack DB does not, so Discover uses
  `useRowsWhileLoading`.
- **TMDB is enough.** No second catalogue API is needed for phase 1.
- **No release pattern is assumed.** Every episode has its own date. Whole seasons, halves, three at once and
  weekly all follow from grouping episodes that share a date.
- **Next episode** is the first one you have not watched that is out. Specials (season 0) can be ticked, but
  never count. Ticking an episode with earlier ones open asks whether those were watched too.
- **What you did syncs, what TMDB says does not.** `watched_episodes`, `watched_movies` and `muted_titles` have
  one row per fact and a key made from the title (`tv:1399:s1:e3`), so two phones or an import can't make
  duplicates. Episodes and dates are in `catalogue_*` tables, which are only a cache.
- **Watched belongs to the title**, not to a list. In phase 4 it can fill `marks.watched_at` of a shared list.
- **Today is the date on the phone.** TMDB gives a date without a time, so dates are compared as text and
  never go through a time zone. An American evening show can therefore say "today" some hours early in Nairobi.
  Alerts say "comes out on Friday 25 Dec", not "is out", and name the day because they can arrive late.
- **Country:** the phone's region, which can be changed in Settings. If TMDB has no date there it uses the US date,
  and then the first date anywhere, and says which. This matters: on 24 December 2026 TMDB knew no theatrical date
  for Kenya at all.
- **"In theatres now" lasts 60 days** unless a digital date comes first. TMDB does not say when a movie leaves.
- **Alerts are on for everything you save**, once you allow notifications. The bell on a title turns it off.
  They are planned on the phone, so there is no push server.

### Alerts while the app is closed

Tried on 24 December 2026 on an Infinix X6531 (Android 14), charging and with the screen on. Its battery saver
("Hiber" in logcat) freezes an app about 5 seconds after you leave it, and takes its alarms and jobs away.

| How the app was left | What happened to an alert planned a few minutes ahead |
| -------------------- | ----------------------------------------------------- |
| Home button, so its process stays, frozen | Not shown on time: 3 of 3 were still missing 4 to 11 minutes later. All 3 came within seconds once the process ended. Showing one alert starts the process, so a later one can be held again |
| Removed from recent apps, or its process ended | Shown on its own, 1.5 minutes after its time, within Android's normal margin |
| Force-stopped | Android forgets it. Cinq plans everything again at the next start and shows what was missed (that last part only in tests) |
| Phone switched off at that time | Not tried. From its code, `expo-notifications` drops an alert whose time passed when the phone starts again |

So while the app is closed alerts are **held back, not lost**, and can come hours late. How late in daily use is not known yet.
A 9:00 alert has a normal margin of up to an hour on any phone.

| Option | For | Against |
| ------ | --- | ------- |
| **Accept late alerts in the beta** (chosen) | Nothing to ask or build. A release day is not urgent, and the watchlist is right when opened | Can be late on phones like this one |
| Ask to exempt Cinq from battery saving | No server | The person must change a phone setting. Not tried here |
| Alarm-clock alarms (`delivery: "alarmClock"`) | Meant to survive battery savers | Needs a permission the person must turn on in settings, shows an alarm icon all the time, and is meant for urgent things. Not tried here |
| Push from the server | Does not need the phone's alarms | The server must know what each person waits for, which breaks "no account, on your phone". Not tried here |

Decided on 24 December 2026: late alerts are fine for the beta. Making them sturdier is in the hardening round in
[TODO.md](TODO.md). Try the battery exemption first: a line in Settings that opens the phone's page for it.
Push fits phase 4, where there are accounts and a server anyway.

### What TMDB offers

| Needed | Where |
| ------ | ----- |
| Next and last episode | `next_episode_to_air`, `last_episode_to_air` in show details |
| A date per episode | season details, `air_date` |
| Several seasons in one request | `append_to_response=season/1,season/2`, at most 20. 21 gives a 400 |
| Dates per country and kind | `release_dates`: 1 premiere, 2 limited, 3 theatrical, 4 digital, 5 physical, 6 TV |
| Upcoming titles | discover with `primary_release_date` or `first_air_date` in the future |

- A season's response is mostly guest stars and crew: 20 seasons were 1 MB. Cinq keeps only the episode fields.
- Unreleased titles have no votes, so the minimum of 10 votes must go for them.
- Sorting upcoming movies by date gives obscure titles first. Popularity is the better default.
- Filtering by `region` and `release_date` also returns old movies that are shown again (Star Wars, 1977).
  The primary date does not.
- About 40 requests per second are allowed, and a 429 must be respected.

### Showly

- It is open source, GPL-3.0, and the code now belongs to Trakt (`github.com/trakt/showly`). We may learn
  from it. Copying code would put Cinq under the GPL too.
- **Trakt** is its source for shows, episodes, exact air times and progress. **TMDB** gives images, cast and where to
  stream. Its README says so.
- It opens on Progress: next episode, a bar, how many are left and one button to tick it. Beside it are
  Calendar (today, next month, later) and History. Discover and Collection are the other tabs.
- Its alerts are also planned on the phone (WorkManager), without a server.

Sources: [release types](https://developer.themoviedb.org/reference/movie-release-dates),
[regions](https://developer.themoviedb.org/docs/region-support),
[append](https://developer.themoviedb.org/docs/append-to-response),
[rate limits](https://developer.themoviedb.org/docs/rate-limiting),
[Showly](https://github.com/trakt/showly),
[expo-notifications](https://docs.expo.dev/versions/latest/sdk/notifications/),
[exact alarms](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms),
[battery savers on phones of this maker](https://dontkillmyapp.com/tecno). Limits and sizes were measured with
real requests.

## Phase 2: import from Trakt

**Signing in to Trakt has nothing to do with Firebase.** Firebase says who you are in Cinq. Trakt only gives this
phone permission to read your Trakt account. You can import without a Cinq account, and the Trakt token stays in
the phone's secure storage.

What we know:

- Trakt recommends OAuth with **PKCE** for mobile apps. It needs **no client secret**, so nothing has to go
  through our server. Secrets are being phased out for user sign-in.
- It asks for an `https://` return address (a verified Android App Link) and advises against `cinq://`. So we need
  a domain that serves `assetlinks.json`. The API can do that once it is deployed. The **device code** flow,
  where you type a code on Trakt's page, needs no return address and is a good first version.
- Access tokens last 7 days. Each refresh token works once, so the new one must be saved at once.
- Limits: 500 reads per 5 minutes and 1 write per second per user. An import only reads.
- Movies, shows and episodes come with TMDB ids, so they map straight onto our keys.
- Free for free and paid apps. We must show "Cinq uses Trakt but is not endorsed or certified by Trakt" in
  Settings and in the store text. An app that nobody uses for 30 days is deleted.
- Apps on the free tier count towards a limit of **community apps per Trakt user**. Someone who already uses
  another app may have to disconnect it. Reports say one app since July 2026; Trakt's own docs name no number.
  Being exempt costs $149 a month.
- Trakt also lets people download their data. Importing that file needs no sign-in and no app slot.

Plan:

1. Import the **downloaded file** first, as a new choice next to the existing import in Settings.
2. Then sign-in with the device code, and read watched, watchlist, lists and ratings, page by page.
3. Write through `insertMissing`, so running it twice adds nothing. Keep Trakt's own watch dates.
4. Show what will be added before adding it.
5. Two-way sync is a separate decision. Trakt does not remove duplicate plays, so we would have to.

Open: does Dennis want a one-time import, or to stay connected?

Sources: [authentication](https://developer.trakt.tv/docs/authentication-oauth),
[PKCE](https://developer.trakt.tv/docs/pkce), [use policy](https://developer.trakt.tv/docs/api-use-policy),
[rate limits](https://developer.trakt.tv/docs/rate-limiting), [premium](https://developer.trakt.tv/docs/premium).
The one-app report is from a search summary and was not confirmed.

## Phase 3: rating, and passing it on

| Site | Can Cinq send a rating? | What we can do |
| ---- | ----------------------- | -------------- |
| Trakt | Yes, 1 to 10, movies, shows, seasons and episodes | Send it, with the sign-in from phase 2 |
| TMDB | Yes, movies and shows, after the user approves a session | Send it. Optional |
| Letterboxd | Only with an API key, given on request. They refuse private and personal projects | Open the film (`letterboxd.com/tmdb/{id}`), and export a CSV that they import. Films only |
| IMDb | No public way found. Their API sells data to read | Open `imdb.com/title/{imdb_id}` |
| Rotten Tomatoes | No public way found. The developer site could not be opened | Open their search |

Plan:

1. A synced `ratings` table, one row per title (later also per episode), 1 to 10. Shared lists use 1 to 5, so
   decide on one scale before building. Recommendation: 1 to 10 everywhere, shown as half stars.
2. "Rate on…" with links to the sites. `external_ids` already brings the IMDb id.
3. Send to Trakt when connected.
4. Letterboxd export: `tmdbID,Title,Year,Rating10,WatchedDate`, at most 1 MB per file.
5. Ask Letterboxd for access once Cinq is public.

Sources: [Letterboxd API](https://letterboxd.com/api-beta/),
[Letterboxd import](https://letterboxd.com/about/importing-data/), [IMDb data](https://data.imdb.com/),
[TMDB rating](https://developer.themoviedb.org/reference/movie-add-rating),
[Trakt API code](https://github.com/trakt/trakt-api).

## Phase 4: sharing and community

**Goal:** a tester shares a list with a friend, and both add, watch and rate titles in it, online or
offline. Private lists keep working with no account.

Decided:

- **Server:** Cloudflare D1 behind `apps/api`. Firebase is only for sign-in. No Firestore.
- **Phone:** `event-sourced-sqlite` in a second file per account, `cinq-shared-{uid}.sqlite`.
  Private lists are in `cinq-lists.sqlite`, which never syncs. The first start copies them from the
  old `cinq.sqlite`, which stays as it was.
- **Tables:** `packages/db`. `src/phone` holds the phone's Drizzle tables and their migrations
  (`pnpm --filter @cinq/db db:generate` after a change), `src/server` describes the D1 tables, whose
  migrations are in `apps/api/migrations`. The phone reads with plain Drizzle queries.
- **Design and reasons:** [prototypes/shared-lists](prototypes/shared-lists/README.md). It was
  tested with `event-sourced-collection`; `apps/api/test/shared-lists.test.ts` repeats it with
  `event-sourced-sqlite`.

### In this version

- Private lists (built)
- Email sign-in, asked for only when you share or join (built)
- Share a list with an invite link or code. Everyone who joins can edit.
- Add and remove titles, and see who added them
- Mark watched and rate, and see everyone's ratings
- Rename or delete a list, remove a member, leave a list

Phones sync when the app opens, on pull-to-refresh, and at :00, :15, :30 and :45. While the app is
closed they sync hourly, in the first 20 minutes. Every phone uses the same moments, so the server and
D1 wake up once for all of them. An edit waits for the next slot. The times are in
`apps/mobile/src/data-access-layer/event-sourced-sqlite/shared-lists/sync-slots.ts`.

### Steps

#### 2. Server

- [x] D1 tables as a migration
- [x] `GET` and `POST /v1/sync`
- [x] Create, look at and accept an invite; remove a member; leave; delete a list
- [x] Tests with real local D1 and real `event-sourced-sqlite` phones

#### 3. Phone

- [x] Private lists on `event-sourced-sqlite`, with their old contents
- [x] Open the shared database in its own provider, only while signed in (`useSharedLists`)
- [x] Sync slots and a background task
- [x] Run `cinq://sync-check` on a phone (see `apps/api/README.md`). Passed on an Infinix X6531 on 24 December,
      also with the app closed: Android started it and it sent the waiting edits
- [ ] Before sharing ships: take the newest `event-sourced-sqlite`. The copy in `vendor` does not have the
      change that lets a phone sync outside the 20 minutes after it missed a whole hour
- [ ] Decide whether to send unsent edits when someone leaves the app. The Infinix freezes a closed app
      after one background run, so edits can otherwise wait until the app is opened again
- [x] Sync transport. **Only pass on the HTTP status for 413.** The engine counts every error that has
      a numeric `status` as an attempt and drops the edit after 8. `ApiError` uses status 0 when
      offline, so passing it on would lose edits.
- [x] Use `pushBatchSize: 10`, and share long lists in transactions of at most 400 titles
- [x] Functions for every edit of a shared list (`shared-lists/rows.ts`). No screen uses them yet.
- [ ] Share a private list: copy it under a new id, then remove the private one
- [ ] Lists hub shows private and shared lists together
- [ ] Share sheet, join screen (`cinq://join/{code}`), members screen
- [ ] Watched and rating on a title in a shared list
- [ ] Say so when the server refused an edit (`events.deadLetters()`)
- [ ] Refresh the token after sign-up, so it carries the person's name

#### 4. Try it

- [ ] Two real phones, including edits made offline on both
- [ ] Send it to 5 to 10 people

### Queue

Roughly in this order. None of it changes the tables above in a breaking way.

1. Activity inbox and push notifications
2. Emoji reactions, "watched with"
3. Viewers (read-only members)
4. Usernames, friends, finding people
5. Public lists
6. Community lists: votes, follows, rankings
7. Nudges, trending, live updates

Server upkeep to add before opening this to the public: a limit on titles per list, pruning old
`receipts` and `invites`, and deleting an account's data.

### Open question

When someone leaves, the titles they added and their ratings stay in the list. Keep it that way?

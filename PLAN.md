# Cinq: the plan

Four phases, in this order. Sharing is **not** in the first beta.

On 25 December 2026 we switched the data layer to [Jazz](https://jazz.tools), mostly for its permissions, and took
SQLite out of the app. The screens stay as they are. What that changes is under "Move to Jazz" in phase 1, and in phase 4.

| Phase | What | State |
| ----- | ---- | ----- |
| 1 | The basics: lists, show progress, calendar, release dates, alerts | built; the move to Jazz is in code and tests, not yet on a phone |
| 2 | Import from Trakt | researched |
| 3 | Rating, and passing it on | researched |
| 4 | Sharing and community | Jazz schema and permissions built and tested; no server yet |

Research was done on 24 and 25 December 2026. Sources are at the end of each part.

## Start here

Where we stopped on 25 December 2026: phase 1 is on the branch `phase-1-watch-tracking`, not merged into `main` yet.
Jazz is the only store in the app. "Cinq (Preview)" on the Infinix is older and can't run this code, because Jazz has a
native part.

1. **First GitHub preview build**, when Dennis asks for it: push to `preview`. How it works is under "Releases".
2. **Check Jazz on the phone**: step 2 of "Move to Jazz". **Export your lists in Settings before updating**, and import
   the file afterwards: the new app can't read the old SQLite files.
3. **Use it for a while**, and fix what lands under "Rough edges".
4. **Merge the branch into `main`.**
5. **Phase 2: import from Trakt**, starting with the downloaded file. First answer: a one-time import, or stay connected?

Phase 3 and 4 follow in that order. The hardening round in [TODO.md](TODO.md) comes after the first beta.

## Phase 1: the basics

**Goal:** open Cinq and see what to watch next, on your own phone, with no account, also offline.

- [x] Tabs: Lists, Calendar, Discover, Settings. The app opens on your lists, or on Discover while they are empty
- [x] Shows: next episode, how many are left, tick it off from the list
- [x] Inside a list: what is ready to watch, in theatres and coming up, with a tick and a button to remove a title
- [x] Calendar: every season and movie you saved under the month it starts, with "Running now", "In theatres now" or
      the dates it aired. What ended more than 90 days ago opens on request. A season that comes back after a long break
      is under the month it returns, and an announced one without a date is at the end
- [x] Episodes per season on the show's page, each with its own date
- [x] A show in a list opens on its seasons, each opening to its episodes; the one you are in starts open.
  Movies open their details
- [x] Movies: announced, in theatres on a date, in theatres now, out on digital
- [x] Discover: a release filter (released, next 30 days, this year, next year, all upcoming)
- [x] Discover: search by actor, and see their movies and shows together
- [x] Alerts for saved titles, planned on the phone
- [x] Dates are checked when the app opens. A background task helps between openings, but nothing relies on it
- [x] The export file also carries what you watched

### Move to Jazz

**Why:** sharing needs rules about who may read and change what. With `event-sourced-sqlite` we wrote those ourselves,
in SQL on the server. Jazz has them as part of the schema, together with accounts, sync and invites.

**How it works**

- **Jazz is the only store.** It holds what you did (lists, titles, watched, muted) and what TMDB said about those titles
  (dates, seasons, episodes), so progress and the calendar work offline. There is no second copy of anything.
- **Reading:** `LibraryProvider` reads everything once with Jazz's `useAll`, above all screens. Screens and the bookmark
  on every poster take it from there, so none of them has to load, and a change shows up everywhere by itself. A
  TanStack DB collection for Discover isn't needed. Progress, the calendar and alerts are plain functions over that data.
- **Writing:** one `db.transaction` per change, called through a mutation. Outside React, such as in the background
  check, the same session is used through `openLibrary()`.
- **Only on this phone**, in AsyncStorage: settings, and which alerts were planned.
- **Two rows for one thing** can happen when two phones add it while they are apart. Reading shows it once, and removing
  it removes both.

**Not live.** There is no server yet, so there is no connection at all. Jazz has no setting to slow its sync down, and we
don't build one: once there is a server, it syncs the way Jazz does by default.

**Steps**

1. [x] Schema, permissions, and the whole app on Jazz. Tested in Node, also with two phones and a real Jazz server
2. [ ] On the phone, with a preview build:
   - [ ] Import the exported file: lists and what you watched are all there
   - [ ] Jazz keeps its data: close the app and open it again. Node can't test this
   - [ ] The app starts about as fast as before, also with many lists
   - [ ] Ticking and saving feel instant, and marking a long season is fine
   - [ ] The background check still finds new dates while the app is closed
   - [ ] Note the size of the APK. It was 47.7 MB, with SQLite and without Jazz
3. [x] Remove SQLite, `event-sourced-sqlite`, `event-sourced-collection` and the benchmark screens from the app
4. [x] Remove the D1 routes, tables and tests for shared lists from `apps/api` and `packages/db`, with `vendor/`
5. [ ] Server and Firebase sign-in: "Steps" in phase 4
6. [ ] iOS. `jazz-rn` has it, but we have not built Cinq for iOS

**Good to know**

- `jazz-tools` and `jazz-rn` must be the same version (`2.0.0-beta.11`), and a new version needs a **new native build**,
  not an update over the air. Raise `version` in `app.config.ts` with it once updates over the air are used.
- Jazz keeps a separate store per server, so the first sign-in opens an empty one. The phone's lists then have to be
  read from the old one and added with `mergeLibrary`, as an import does.
- TMDB's dates will sync between the phones of an account too. They are small, and seasons are only written when they
  changed.

Sources: [Jazz docs](https://jazz.tools/llms-full.txt),
[React Native](https://jazz.tools/docs/react-native-expo/project-setup),
[code](https://github.com/garden-co/jazz). On the laptop, reading 500 titles, 1,000 seasons and 6,000 watched episodes
takes 0.16 s, and a tick is on screen after 15 ms. A phone is slower.

### Rough edges

What comes up while using the app. Fix these before starting phase 2, or move them to the hardening round.

- [ ] Nothing noted yet

### Before the first beta goes out

- [ ] The phone check of "Move to Jazz"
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

1. **Try things out: GitHub Actions.** Push to the `preview` branch. `.github/workflows/phone-apk.yml` checks the types
   and tests, then builds "Cinq (Preview)" for arm64 phones. We expect 20 to 30 minutes.
   - The branch `development` builds "Cinq (Dev)" the same way. That one needs `pnpm dev` running on the laptop.
   - It runs only for those two branches and only when the owner pushes. Pull requests never start it.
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
- **One row per fact.** Every watched episode has its own row, so changes from two phones add up instead of replacing
  each other. What TMDB says is next to it in the `catalogue_*` tables, and can always be fetched again.
- **Watched belongs to the title**, not to a list.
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

**Signing in to Trakt has nothing to do with Firebase or Jazz.** Firebase says who you are in Cinq. Trakt only gives this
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
3. Write through `mergeLibrary`, like the export file, so running it twice adds nothing. Keep Trakt's own watch dates.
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

1. A `ratings` table in Jazz, one row per title (later also per episode), 1 to 10, shown as half stars. Shared lists
   use the same table and scale.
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

Decided on 25 December 2026. This replaces Cloudflare D1 with `event-sourced-sqlite`, which was built and tested but
never used by a screen.

- **Data and permissions:** Jazz. The rules are in `packages/db/jazz/schema.ts`, next to the tables, and
  `packages/db/test/jazz-permissions.test.ts` tries them against a real Jazz server.
- **Sign-in:** Firebase, as before. Jazz accepts its token and gives each person a Jazz account. No Firestore.
- **Server:** Jazz inside `apps/api`, on Cloudflare: a Durable Object that sleeps while nobody is connected. Jazz calls
  its Cloudflare support **experimental**. If it disappoints, the same code runs on an ordinary server with Node.
- **Sync:** what Jazz does by default. Screens don't show who is online or typing, and nothing depends on being live.

### Who may do what

| | Owner | Editor | Viewer | Anyone else |
| --- | --- | --- | --- | --- |
| See a private list | yes | yes | yes | no |
| See a public list | yes | yes | yes | yes |
| Add and remove titles | yes | yes | no | no |
| Rename, delete, make public | yes | no | no | no |
| Invite and remove people | yes | no | no | no |
| Leave | – | yes | yes | – |

What you watched and muted is visible to nobody else, also in a shared list.

### In this version

- Private lists on all phones of an account
- Email sign-in, asked for only when you share, join or want your lists on another phone
- Share a list with an invite link or code, for editors or viewers
- Add and remove titles, and see who added them (Jazz records who made a row)
- Share that you watched something, and your rating, with the people in a list. This needs a table of its own, because
  what you watched stays private
- Rename or delete a list, remove a member, leave a list

### Steps

1. **Server**
   - [ ] Mount Jazz in `apps/api` (`jazzWorker` and `durableObjects` from `jazz-tools/cloudflare`, with
         `lifecycle: "hibernate"`). Needs `nodejs_compat` and a compatibility date of 15 September 2025 or later
   - [ ] Check Firebase tokens with `fromJWT`: issuer `https://securetoken.google.com/cinq-8ecc6`, audience `cinq-8ecc6`
   - [ ] Try it locally with a phone over `adb reverse`, then see what hibernation and requests cost
   - [ ] Create and accept invites through the API: the permissions let only the owner add members
   - [ ] Deploy (Dennis)
2. **Phone**
   - [ ] Pass `serverUrl` and the Firebase token to Jazz (`library/jazz.ts`) after sign-in, and move the phone's lists into
         the account
   - [ ] Decide what the phone shows after signing out
   - [ ] Say so when the server refused a change
   - [ ] Shared and public lists with `useAll` on their own screens: `LibraryProvider` only reads your own lists
   - [ ] Lists hub shows private and shared lists together
   - [ ] Share sheet, join screen (`cinq://join/{code}`), members screen
3. **Try it**
   - [ ] Two real phones, including changes made offline on both
   - [ ] Send it to 5 to 10 people

### Queue

Roughly in this order.

1. Activity inbox and push notifications
2. Emoji reactions, "watched with"
3. Usernames, friends, finding people
4. Public lists: the permission exists, a place to find them doesn't
5. Community lists: votes, follows, rankings
6. Nudges, trending

Before opening this to the public: a limit on titles per list, and deleting an account's data.

### Open question

When someone leaves, the titles they added stay in the list. Keep it that way?

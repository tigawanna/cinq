# Cinq: the plan

Five phases, in this order. Sharing is **not** in the first beta.

**Jazz goes, SQLite is back** (decided on 1 January 2027). The library is in `expo-sqlite` again, and sharing will run on a plain
Cloudflare Worker with D1. The model and the order of the steps are in [DATA-MODEL.md](DATA-MODEL.md), and why is under "Back to
SQLite". Where this plan still says that Jazz does something, that file wins.

**Trakt is the only sync for now** (decided on 25 December 2026). There is no Cinq
server and no Cinq account in the beta: nobody knows the app yet, so it isn't worth $5 a month or a second copy of what
Trakt already keeps. Until we know how Cinq earns money, as much as possible stays in Trakt. See "What syncs, and where".

| Phase | What                                                              | State                                                |
| ----- | ----------------------------------------------------------------- | ---------------------------------------------------- |
| 1     | The basics: lists, show progress, calendar, release dates, alerts | built. **Now: the first release on Google Play**     |
| 2     | Your account: the same Cinq on all your phones                    | built, **on hold** until there is a server           |
| 3     | Trakt: import, and the only sync                                  | built. The sync still has to run with a real account |
| 4     | Rating, kept in Trakt too                                         | researched, next                                     |
| 5     | Sharing and community                                             | permissions built and tested, needs a server         |

Research was done from 24 to 27 December 2026. Sources are at the end of each part.

## Start here

Where we stopped on 27 December 2026. The branch `phase-1-watch-tracking` is wider than its name: it holds phases 1, 2 (on
hold) and 3, the website, and what Google Play asks for. Nothing of it is in `main` yet.

1. **First release on Google Play:** what is open under "Before the Play Store" in phase 1.
2. **Before 1 February 2027: a release with SQLite.** Do the phone check of "Back to SQLite" first.
3. **Phase 3: run the Trakt sync with a real account.** It is the only sync, so everything else rests on it.
4. **Merge the branch into `main`.** From then on a branch for each phase, named after it.
5. **Use Cinq for a while**, and fix what lands under "Rough edges".
6. **Ask Trakt for Production access** before more than 16 people are invited.
7. **Phase 4: ratings**, which also go to Trakt.
8. **Phase 5: the sharing preview**, and then our own Jazz server. See "Our own server, later".

Phase 2 waits. Don't deploy the whole server (`apps/api/wrangler.jsonc`) or set `EXPO_PUBLIC_ACCOUNTS`: without that the app
doesn't offer accounts.

**The beta uses our TMDB server** (31 December 2026), so testers don't need a key of their own. It is a second, smaller worker,
`cinq-tmdb`, with only the TMDB proxy (`apps/api/wrangler.tmdb.jsonc`, `pnpm --filter @cinq/api run deploy:tmdb`). It fits
Cloudflare's free plan; with Jazz the worker is 8.2 MB, and that plan allows 3. `EXPO_PUBLIC_API_URL` in a build makes it the
default source. A key of your own is still possible in Settings.

The hardening round in [TODO.md](TODO.md) comes after the first beta.

## What syncs, and where

|                                | On the phone | On Trakt                                  |
| ------------------------------ | ------------ | ----------------------------------------- |
| Watched episodes and movies    | yes          | yes, both ways, when "Keep in sync" is on |
| Ratings (phase 4)              | yes          | yes                                       |
| Lists                          | yes          | no. They are imported once                |
| Settings, alerts, muted titles | yes          | no                                        |

- Everybody connects their own Trakt account, and each phone gets the history from there. Trakt is optional: without it
  everything works, and the export file is the only copy outside the phone.
- Trakt doesn't send what changed. It only says **that** something changed. Cinq then reads the history again, about 12
  requests for 2,900 episodes, and adds or removes the difference on the phone.
- A free Trakt account holds [100,000 watched, 10,000 ratings, a watchlist of 250 and 5 lists of
  250](https://forums.trakt.tv/t/updating-trakt-limits-for-2026/101592). Read the real numbers from `GET /users/settings`.
- **When a server comes back** it is for what Trakt can't do: see below.

### Our own server, later

Decided on 27 December 2026. Jazz only keeps things on the phone now, and that is on purpose: it leaves room to grow. Later
we **host the Jazz server ourselves**, for shared and public lists, and so that people can see what you are watching if you
let them. Where is open: a VPS, Fly.io, or Cloudflare for $5 a month, which other projects could use too. The free Cloudflare
plan would be tight. Trakt stays for your own history.

What we keep to until then, so that nothing has to be rebuilt:

- **Every table has its rules from the start**, in `packages/db/jazz/schema.ts`, also while nobody else can read it.
- **What you did and what TMDB says stay in separate tables** (`catalogue_*`). The second can always be fetched again, so it
  never has to be shared.
- **Nothing assumes a server, and nothing assumes there will never be one.** Without an account a phone opens a session
  without a server. An account starts with `mergeLibrary`, as an import does.
- **What only one phone needs stays out of Jazz:** the TMDB key, the Trakt connection, planned alerts, the introduction.
- **Give the server an address of our own domain from day one.** Jazz ties accounts to that address, so with the address
  of a provider, moving to another one would leave everybody with an empty store.

To solve before what you watched can be shared or synced:

- The row of a season also holds when you watched, and what Trakt knows (`trakt_sent`, `trakt_seen`, `trakt_removed`). A read
  rule is for the whole row, so friends would get those too. Move the Trakt columns out, or share a small row of its own.
- Two phones with one account would both send to Trakt. Only one of them may sync.
- Jazz replaces the episode numbers of a season as a whole. See "Decisions" in phase 1.

## What Jazz does for us

Look here before building something: most of it was going to be our own code when the data was in SQLite.

| We need                                 | With SQLite we would have built               | With Jazz                                                                                                                    |
| --------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Lists on a second phone                 | An event log, a sync engine, a server with D1 | It syncs by itself once there is a server                                                                                    |
| Start without an account, sign up later | Two kinds of storage                          | Two sessions of the same database: one without a server, one with. We only add the first to the second                       |
| The same settings everywhere            | Another endpoint                              | A `settings` table                                                                                                           |
| Who may see and change a list           | SQL checks in every route                     | Rules next to the tables, checked by the server                                                                              |
| Invite links                            | Codes, expiry and races in SQL                | A private table and one `serializableTransaction`: [the recipe](https://jazz.tools/docs/recipes/access-control/invite-links) |
| Who added a title                       | A column we fill in                           | `$createdBy` on every row                                                                                                    |
| What changed in a shared list           | An activity table                             | `app.$history.watchlist_items`                                                                                               |
| "Not saved yet", "refused"              | Our own queue and its states                  | `useSyncStatus()` and `db.onMutationError()`                                                                                 |
| Ratings of everyone in a list           | An endpoint that adds them up                 | A table with a read rule, and `useAll`                                                                                       |
| Lists on the web                        | An API for them                               | The same tables and rules, with Jazz's thin client (190 KB, nothing stored)                                                  |
| Older app versions                      | Versioned endpoints                           | Migrations next to the schema. Old and new versions work side by side                                                        |

What it doesn't do: import from other sites, push notifications, finding people by name, and signing in. Firebase
does the signing in.

## Phase 1: the basics

**Goal:** open Cinq and see what to watch next, on your own phone, with no account, also offline.

- [x] Tabs: Discover, Lists, Calendar, Settings. The app opens on Discover (changed on 26 December 2026)
- [x] Shows: next episode, how many are left, tick it off from the list
- [x] Inside a list: what is ready to watch, in theatres and coming up, with a tick and a button to remove a title
- [x] Calendar: every season and movie you saved under the month it starts, with "Running now", "In theatres now" or
      the dates it aired. What ended more than 90 days ago opens on request. A season that comes back after a long break
      is under the month it returns, and an announced one without a date is at the end
- [x] Episodes per season on the show's page, each with its own date
- [x] A show in a list opens on its seasons, each opening to its episodes; the one you are in starts open.
      Movies open their details
- [x] Movies: announced, in theatres on a date, in theatres now, out on digital
- [x] Discover: a release filter (released, in theatres, on digital, next 30 days, this year, next year, all upcoming). In theatres and on digital are for movies only.
      In theatres means a theatrical date in the last 60 days, as in the lists
- [x] Discover: search by actor, and see their movies and shows together
- [x] Alerts for saved titles, planned on the phone
- [x] Dates are checked when the app opens. A background task helps between openings, but nothing relies on it
- [x] The export file also carries what you watched
- [x] What you watched is one row per season, with the episode numbers in it (26 December)
- [x] An introduction at the first start: Discover, progress, the calendar and that Cinq needs no account, then the TMDB key,
      Trakt and alerts. The button and the dots are at the bottom of every step. Each can be skipped, and it goes on where it was when Android closes the app. Who already has a key or a saved title never sees it (27 December)
- [x] Every screen size, and turning the phone. On an unfolded phone or a tablet two screens fit side by side: lists and
      their titles, seasons and their episodes, shows and movies in the calendar (27 December)
- [x] Turning or unfolding keeps the posters and your place in the list. See "Turning the screen" (27 December)
- [x] The tab bar goes away while you scroll down and comes back when you scroll up (27 December)
- [x] In a wide window the tabs are at the side: a strip on a tablet on its side, a sidebar with names on a Chromebook (27 December)
- [x] Android has a navigation bar over the whole width. The floating one is kept for iOS, in `TabBar.tsx`. The icon of the
      current tab is filled, the others are outlines (30 December)
- [x] Paste the list you kept in your notes, one title per line, and pick the right movie or show line by line. It goes on
      where you stopped. Cinq has no AI: for a messy list it shares a prompt with an AI app of your own (30 December)

### Back to SQLite

Decided on 1 January 2027, a week after the move to Jazz below. Jazz is 9 to 10 MB of a download of 32 MB, its server is more
work to host than we want, and its native part fails Google's 16 KB check. From **1 February 2027** Google refuses updates that
fail it.

- The library is in SQLite. At its first start the new version copies everything out of Jazz, with what Trakt knows, in one
  transaction. It checks that every row arrived. If that stops halfway, the next start does it again. Jazz's own data stays as it is.
- This version still contains Jazz, for that copy only. So it has to be out before 1 February 2027.
- An import is all or nothing now. It was 50 rows at a time.

**On the phone,** with a preview build, because SQLite is native code:

- [ ] Install it over a version with Jazz: lists, progress, settings and the Trakt connection are the same
- [ ] The first sync with Trakt after that adds no second plays
- [ ] How long the first start takes, and the ones after it
- [ ] Ticking feels instant, also with a long history
- [ ] The background check still finds new dates while the app is closed
- [ ] `libexpo-sqlite.so` passes the 16 KB check

**Next release:** take out `jazz-tools`, `jazz-rn`, `library/from-jazz` and `packages/db/jazz`. Who skips the version with both loses what is
on the phone, so wait until the testers have it, or ask them to export first.

### Move to Jazz

Replaced by "Back to SQLite" above. Kept for why it was done.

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
- **Only on this phone**, in AsyncStorage: whether alerts are on, which ones were planned, where movie data comes from, and
  the filters and tab you used last. Your own TMDB key is in the phone's secure storage. Settings are in Jazz.
- **Two rows for one thing** can happen when two phones add it while they are apart. Reading shows it once, and removing
  it removes both.

**Not live.** Without an account nothing is sent anywhere. With one, it syncs the way Jazz does by default. Jazz has no
setting to slow that down, and we don't build one. No screen depends on being live.

**Steps**

1. [x] Schema, permissions, and the whole app on Jazz. Tested in Node, also with two phones and a real Jazz server
2. [ ] On the phone:
   - [x] Jazz keeps its data: the app was closed completely and opened again (25 December, "Cinq (Dev)")
   - [ ] Import the exported file: lists and what you watched are all there
   - [ ] The app starts about as fast as before, also with many lists
   - [ ] Ticking and saving feel instant, and marking a long season is fine
   - [ ] The background check still finds new dates while the app is closed
   - [x] Size of the APK: 66.7 MB. It was 49.6 MB. Jazz's native part is 18.5 MB, SQLite's was 1.7 MB
3. [x] Remove SQLite, `event-sourced-sqlite`, `event-sourced-collection` and the benchmark screens from the app
4. [x] Remove the D1 routes, tables and tests for shared lists from `apps/api` and `packages/db`, with `vendor/`
5. [ ] Server and Firebase sign-in: phase 2
6. [ ] iOS. `jazz-rn` has it, but we have not built Cinq for iOS

**Good to know**

- `jazz-tools` and `jazz-rn` must be the same version (`2.0.0-beta.11`), and a new version needs a **new native build**,
  not an update over the air. Raise `version` in `app.config.ts` with it once updates over the air are used.
- Jazz ties a phone's account to the server's address, or to having none. So a phone without an account always opens a
  session **without** a server, and an account has a session of its own. A new server address means a new, empty store
  for accounts, which fills from the server; lists on phones without an account don't notice.
- `jazz.eraseRows` (server) refuses every table that wasn't in the **first** version of the schema. `settings` gets around
  it with `.history("latest")`: overwrite the row with empty values, then delete it. New tables with something personal
  in them (ratings, profiles, invites) need the same, in `apps/api/src/routes/account.ts`, or Jazz has to fix it.
- **A change to the schema needs a migration** now that phones have data: `pnpm --filter @cinq/db jazz:migrate <name>`.
- TMDB's dates will sync between the phones of an account too. They are small, and seasons are only written when they
  changed.

Sources: [Jazz docs](https://jazz.tools/llms-full.txt),
[React Native](https://jazz.tools/docs/react-native-expo/project-setup),
[code](https://github.com/garden-co/jazz). On the laptop, reading 500 titles, 1,000 seasons and 6,000 watched episodes
takes 0.16 s, and a tick is on screen after 15 ms. A phone is slower.

### Rough edges

What comes up while using the app. Fix these before starting phase 2, or move them to the hardening round.

- [ ] Lists on a small tablet: on its side the list is beside your lists, upright it isn't there. Turning there and back
      therefore starts that list at the top again

### Before the first beta goes out

- [ ] The phone check of "Back to SQLite"
- [x] Send crash reports from preview builds
- [x] Let cloud preview builds receive `google-services.json`
- [x] Stop a tester build that has no public API address
- [x] The app works without our API: no address needed, and the server is only offered when a build knows one
- [x] First preview build on GitHub, installed on the phone (see "Releases")
- [ ] Install the build on two phones and try phase 1. Note for each alert when it came: see "Alerts while the
      app is closed"

### Builds

Tried on 24 December 2026 from a clean copy of the project, with the locked versions, for arm64 phones only:

| Build                         | Result                                                                       | Size    |
| ----------------------------- | ---------------------------------------------------------------------------- | ------- |
| Preview APK                   | builds, installs, starts in about 1.5 s on the Infinix                       | 47.7 MB |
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
   - The branch `development` builds "Cinq (Dev)" the same way. That one needs `pnpm dev` running on the laptop, and also runs
     on the emulators (x86_64).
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

Builds without a server address and Firebase hide signing in. What turns it on is in phase 2, under "Dennis".

Before the Play Store (the answers for its forms are in [store/play](store/play/README.md)):

- [x] Take out the advertising ID permission, which Firebase Analytics adds. In Play Console the answer is "no"
- [x] Take out "show over other apps" (`SYSTEM_ALERT_WINDOW`): Cinq has no use for it
- [x] Link the privacy policy in the app
- [x] Try the introduction and the two panes on the emulators. Folding keeps the step, typed text, list and season.
      Not tried: a screen that is half open
- [ ] Watch for an empty Discover after the display changes. Seen once on the emulator with the old list, never since
- [ ] Turn the tablet with a preview APK. The numbers in "Turning the screen" come from the development app, with production JavaScript
- [x] Screenshots of a phone, a tablet and a foldable, in `store/play`
- [x] Google's reviewer needs no TMDB key any more: the app uses our server
- [ ] `pnpm build:store`, and upload the AAB to closed testing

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
- **Watched episodes are one row per season** (since 26 December 2026), with the episode numbers in an array. Next to it are
  the times and what Trakt knows, because the sync needs those. Before, every episode had a row. With 12,000 episodes in
  800 seasons, on the laptop:

  |                              | A row per episode | A row per season |
  | ---------------------------- | ----------------- | ---------------- |
  | Rows                         | 12,000            | 800              |
  | Size on disk (a Jazz server) | 1.6 MB            | 0.4 MB           |
  | Reading the library          | 130 ms            | 30 ms            |
  - Phones move their old rows by themselves, a few at a time. Jazz keeps what is deleted, so that makes such a phone faster
    but **not smaller**: moving 12,000 rows added 1.4 MB. To get the space back: export, clear the app's data, import.
  - **The price:** Jazz replaces an array as a whole. When two phones of one account tick episodes of the **same season**
    while both are offline, the last one to sync wins. That can't happen without a server, and with Trakt the next sync
    brings back what Trakt already has. Decide before accounts go live whether that is good enough.
  - What TMDB says is next to it in the `catalogue_*` tables, and can always be fetched again.

- **Two panes are equally wide**, from 670 dp. That includes the inner screen of the foldables we know, and puts the fold
  between the panes without native code. `PaneWidth` tells what is inside how wide it is. A phone that stands half open gets
  no layout of its own.
- **Tabs at the side** (`navigation-place.ts`): a strip from 840 dp, a sidebar with names from 1200 dp, and only in a window
  that is at least 1.3 times as wide as it is high. An unfolded phone is nearly square and keeps the bar at the bottom,
  or the two panes would no longer meet at the fold. No drawer: that hides four tabs while there is room for them. Pages
  above the tabs, such as a title, have the whole window.
- **Turning the screen** (27 December 2026, measured on an Android 14 tablet of 800x1280). Android gives the rows their new
  width at once, and only then tells the app, which needs 1 to 4 frames to draw other columns. In between the old rows are stretched.
  - The grid is a **Legend List** (`GridList`). A FlatList starts over with another number of columns: 0.6 s of grey cards.
    FlashList 2 lost your place. Expo UI has no lazy grid, and its rows are still made in JavaScript, so it was not tried.
    Janky frames while scrolling: 1.7 to 6.3%.
  - `useKeepPlace` goes back to the title that was at the top. The height of a row is known beforehand, never measured.
  - `TurnCover` shows empty cards over the list meanwhile (`PlaceholderCards`), then fades away. It works by layout alone,
    because no code of ours runs in the frames it has to hide. The cards are there for 0.22 to 0.33 s. The heading and
    the tabs stay in view: a cover over the whole page was tried, and an empty screen was confusing.
  - `NavigationFrame` moves the tabs between the bottom and the side, also by layout alone, or they flicker.
  - `SafeSides` keeps the camera and the buttons free on a phone on its side, by layout alone too. As a padding it stayed
    for some frames after turning upright, and squeezed every screen without a cover, such as Settings (30 December).
  - Only Discover's posters need a cover. The other screens are right in the first frame, because they never wait for a size
    from the app (31 December, measured mid-turn on a 360x800 phone with three buttons):
    - `window-insets-store` remembers what the camera and the bars take each way. So the very first turn can still hop once.
    - `SafeSides` gives every screen the same room at the top both ways.
    - `TurnHeight` is a view that is lower on its side by layout alone: the tab bar, the picture of a title, empty screens.
      `BottomRoom` is that for the system's buttons, below a footer.
    - Use `flexWrap` or percent for the rest, not `useWindowSize`: the header of Discover, the panes of Lists, `SegmentedSwitch`.
    - Take the size from `useSafeAreaFrame` when you use it with the insets. `useWindowDimensions` changes some frames
      earlier, and the tab bar jumped because it mixed the two. A simulator with made-up insets did not show that: record
      a real phone with three buttons, frame by frame.
    - Not done: the introduction, which you see once.
  - `activityEnabled` on the tabs: those not in view are drawn later. Without it the empty cards stayed for 0.35 to 0.68 s.
    React also stops the effects of a hidden tab. `useKeepPlace` counts on that to find the place again when a tab opens.
  - Tried and dropped: scaling the cards from their old size to the new one. It started too late, so the end showed first.
  - Not tried: letting Android hold its first frame until the new layout is there. That needs native code.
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

| How the app was left                           | What happened to an alert planned a few minutes ahead                                                                                                                                        |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home button, so its process stays, frozen      | Not shown on time: 3 of 3 were still missing 4 to 11 minutes later. All 3 came within seconds once the process ended. Showing one alert starts the process, so a later one can be held again |
| Removed from recent apps, or its process ended | Shown on its own, 1.5 minutes after its time, within Android's normal margin                                                                                                                 |
| Force-stopped                                  | Android forgets it. Cinq plans everything again at the next start and shows what was missed (that last part only in tests)                                                                   |
| Phone switched off at that time                | Not tried. From its code, `expo-notifications` drops an alert whose time passed when the phone starts again                                                                                  |

So while the app is closed alerts are **held back, not lost**, and can come hours late. How late in daily use is not known yet.
A 9:00 alert has a normal margin of up to an hour on any phone.

| Option                                        | For                                                                                          | Against                                                                                                                                  |
| --------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Accept late alerts in the beta** (chosen)   | Nothing to ask or build. A release day is not urgent, and the watchlist is right when opened | Can be late on phones like this one                                                                                                      |
| Ask to exempt Cinq from battery saving        | No server                                                                                    | The person must change a phone setting. Not tried here                                                                                   |
| Alarm-clock alarms (`delivery: "alarmClock"`) | Meant to survive battery savers                                                              | Needs a permission the person must turn on in settings, shows an alarm icon all the time, and is meant for urgent things. Not tried here |
| Push from the server                          | Does not need the phone's alarms                                                             | The server must know what each person waits for, which breaks "no account, on your phone". Not tried here                                |

Decided on 24 December 2026: late alerts are fine for the beta. Making them sturdier is in the hardening round in
[TODO.md](TODO.md). Try the battery exemption first: a line in Settings that opens the phone's page for it.
Push becomes possible with the accounts and server of phase 2, and fits phase 5.

### What TMDB offers

| Needed                         | Where                                                                             |
| ------------------------------ | --------------------------------------------------------------------------------- |
| Next and last episode          | `next_episode_to_air`, `last_episode_to_air` in show details                      |
| A date per episode             | season details, `air_date`                                                        |
| Several seasons in one request | `append_to_response=season/1,season/2`, at most 20. 21 gives a 400                |
| Dates per country and kind     | `release_dates`: 1 premiere, 2 limited, 3 theatrical, 4 digital, 5 physical, 6 TV |
| Upcoming titles                | discover with `primary_release_date` or `first_air_date` in the future            |
| Movies on digital              | discover with `with_release_type=4` **and** `release_date.lte` today              |

- A season's response is mostly guest stars and crew: 20 seasons were 1 MB. Cinq keeps only the episode fields.
- Unreleased titles have no votes, so the minimum of 10 votes must go for them.
- Sorting upcoming movies by date gives obscure titles first. Popularity is the better default.
- Filtering by `region` and `release_date` also returns old movies that are shown again (Star Wars, 1977).
  The primary date does not.
- `with_release_type=4` alone also gives movies without any digital date: 6 of the first 20 on 26 December 2026. With the date
  all 20 were right. Cinq asks for any country, because TMDB knew only 471 such movies for Kenya and 12,270 for the US.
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

## Phase 2: your account, the same Cinq on all your phones

**On hold since 25 December 2026.** Trakt is the only sync for now. The code stays and is tested, and the app hides it while
it has no server address. Before it is used again: decide what still belongs in it, because what was watched is in Trakt.

### From phone to phone, without a server

Researched on 25 December 2026. **Jazz can't do it.** Phones only connect to a server ("Core"), which accepts every write and
checks the rules. That server runs on Node or Cloudflare. The native code for phones has the connecting side only, and it
refuses an address on the local network that isn't `https`.

| Way                                                                    | What it takes                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The export file, over Quick Share**                                  | Works now: Export, pick the other phone, and Import there. It adds and never removes. About 200 KB for 2,900 episodes, no internet                                                                                                            |
| QR code and Wi-Fi                                                      | One phone shows a code with its address and a key, the other fetches the same file. A native TCP module, a QR scanner, a new build, and Wi-Fi that lets phones see each other                                                                 |
| [Nearby Connections](https://developers.google.com/nearby/connections) | Bluetooth and Wi-Fi without a router. Google has it for Android and iOS, but the only React Native module we found is for Android and from 2020, so we would write our own. Asks for "Nearby devices", and up to Android 12 also for location |
| Jazz on a VPS                                                          | A real sync, both ways, all the time. It is built (this phase)                                                                                                                                                                                |

The second and third only **move** a library once. Keeping two phones the same that way means building our own sync.
**Choice:** use the file now, and make it easier if testers ask for it.

**Goal:** sign in on a second phone and find your lists, what you watched and your settings there. Without an account
nothing changes: everything works, and stays on the phone.

This was part of sharing. It comes first now because everything after it needs it: settings and ratings sync without
further work, an import is done once and is on every phone, and sharing is then only screens and invites.

**How it works**

- **Signing in** is Firebase, with email. It is offered in Settings and never asked for.
- **Server:** Jazz inside `apps/api`, on Cloudflare: a Durable Object that sleeps while nothing happens
  (`lifecycle: "hibernate"`). It checks the Firebase token and gives each person a Jazz account. Jazz calls its
  Cloudflare support **experimental**. If it disappoints, the same code runs on an ordinary server with Node.
- **Signing in** adds what is on the phone to your account with `mergeLibrary`, as an import does, new account or not. The
  phone's own lists are only emptied once the server has everything. If it fails, nothing changed.
  Jazz's `linkDeviceAccount()` can't do this: see "Good to know" in phase 1.
- **Signing out** waits until everything is saved to your account, and leaves an empty Cinq on the phone. While
  something isn't saved, it says so and doesn't sign out.
- **Settings** are one row for all your phones: theme, wallpaper colours, accent and country. A phone can have its own row
  instead ("Same settings on all your phones", in Settings). Alerts stay per phone, because the phone asks for that
  permission. The TMDB key never leaves the phone.

**Steps**

1. [x] A `settings` table with its migration, and the Settings screen on it
2. [x] Jazz in `apps/api`, with the Firebase token. Tried with real Jazz clients against `wrangler dev`: 6,000 episodes in
       one change took 7 s to save and 0.5 s to reach the other phone
3. [x] The phone: server address and token, signing in, signing out, adding a guest's lists to an account
4. [x] Settings shows whether everything is saved to your account
5. [x] Deleting your account and everything in it, from the app. The Play Store requires it
6. [x] The GitHub build takes `google-services.json` from the secret `GOOGLE_SERVICES_JSON`, and the server's address from
       the variable `EXPO_PUBLIC_API_URL`. Without them it builds an app without sign in, as before
7. [x] Register `com.tigawanna.cinq.preview` in Firebase, and set that secret (25 December)
8. [ ] Dennis: check in the Firebase console that sign-in with email and password is on, deploy the API (`pnpm --filter @cinq/api run deploy`), and set `EXPO_PUBLIC_API_URL` on GitHub and expo.dev
9. [ ] Real Firebase sign-in on a phone. So far it was tried with a made-up person and a server on the laptop
10. [ ] Two real phones, including changes made offline on both. See what hibernation and requests cost

**To decide later:** TMDB's dates are stored per account, so two people with the same show store them twice. If that
gets costly, the server can keep one copy that everyone reads.

Sources: [Cloudflare](https://jazz.tools/docs/setup/deployment/cloudflare),
[your own sign-in](https://jazz.tools/docs/setup/auth/custom),
[device accounts](https://jazz.tools/docs/setup/auth/device-accounts).

## Phase 3: import from Trakt

**Signing in to Trakt has nothing to do with Firebase or Jazz.** Firebase says who you are in Cinq. Trakt only gives this
phone permission to use your Trakt account. You can do that without a Cinq account. The Trakt tokens stay in the phone's
keystore, and never go to Jazz.

What we know:

- Trakt recommends OAuth with **PKCE** for mobile apps. It needs **no client secret**, so nothing has to go
  through our server. Secrets are being phased out for user sign-in.
- For an app that is open to everyone, PKCE needs an `https://` return address (a verified Android App Link), so a domain
  that serves `assetlinks.json`. The **device code** flow, where you approve a code on Trakt's page, needs no return
  address and no secret either. **We use the device code.** The form for a Development app does ask for an address:
  ours says `cinq://trakt`, which nothing uses.
- The Trakt app "cinq" is a **Development** app: its owner and 16 invited people can sign in (Members, on
  developer.trakt.tv). Opening it to everyone gives a second Client ID, and asks for a privacy policy, a link to the app
  and a link that shows the "not endorsed" sentence.
- Access tokens last 7 days. Each refresh token works once, so the new one must be saved at once.
- Limits: 500 reads per 5 minutes and 1 write per second per user. An import only reads.
- Movies, shows and episodes come with TMDB ids, so they map straight onto our keys.
- Free for free and paid apps. We must show "Cinq uses Trakt but is not endorsed or certified by Trakt" in
  Settings and in the store text. An app that nobody uses for 30 days is deleted, and so is one that was only used for
  testing in its first 30 days.
- Apps on the free tier count towards a limit of **community apps per Trakt user**. Someone who already uses
  other apps may have to disconnect one. Free accounts can connect **two** since 18 September 2026.
  Being exempt costs $149 a month.
- Trakt also lets people download their data. Importing that file needs no sign-in and no app slot.

**Decided on 25 December 2026:** a one-time import, from the downloaded file and from the account with a sign-in.

**How the account import works** (`library/trakt/api.ts`)

- Settings, Trakt, Connect: Cinq shows a code and opens Trakt's page with the code filled in. You approve it
  there. Import then reads the watchlist, favorites, lists, dropped shows and history, 250 rows at a time.
- The rows have the same shape as the files in the ZIP, so the reader, the preview and the writing are shared.
- Trakt also says whether a show has ended, so "Watching" is more exact than with the file.

**How the sync works** (`library/trakt/sync.ts`)

- Off until you turn it on. It covers watched episodes and movies, not lists and not ratings.
- The first time, both histories are added together and nothing is removed. After that, marking and unmarking go both ways.
  Unmarking in Cinq removes every play of that episode on Trakt, because Cinq keeps one time per episode.
- Every watched row has a `trakt` column: `sent`, `seen` or `removed`. So there is no second copy of the history.
  Only what was `seen` on Trakt can later be removed here.
- It runs 10 seconds after the last change, and when the app opens if the last time was over 15 minutes ago. It first asks
  Trakt whether anything changed, and only then reads the history. That also happens once a day.
- Trakt counts a play twice when it is sent twice. So nothing is sent before Cinq knows what changed there, and a request
  whose answer got lost is not repeated: the next sync looks first.
- When more than half of the history on Trakt is suddenly gone, Cinq keeps everything and turns the sync off.
- The connection and the switch are per phone, and two phones can both have it on. Only once two phones share a Cinq account
  (phase 2) should just one of them sync: they would have the same rows, and could send an episode at the same moment.

**How the file import works** (`library/trakt`)

- The file is a ZIP of JSON files in the shape of Trakt's API. Trakt doesn't document it, and we have **not tried a real one
  yet**. The names and fields come from importers of other open source apps, one of them written from a real export:
  [Loomkeep](https://github.com/Logan2234/loomkeep), [Watcharr](https://github.com/sbondCo/Watcharr),
  [Argus](https://github.com/eitchtee/Argus), [TrackGeek](https://github.com/TrackGeek/web).
  Rows that look different are counted and left out.
- Trakt's watchlist goes into the list Watchlist, favorites into Favorites, and each list becomes a list. Seasons and episodes
  in a list become their show.
- Cinq only follows shows that are in a list. So shows you started go into a list "Watching", unless they are in a list
  already or were dropped on Trakt. Finished ones only when they were watched in the last two years: the file doesn't say
  whether a show will come back.
- It shows what will be added first, and never changes or removes anything. Importing twice adds nothing.
- It is one transaction, 1,000 rows at a time. With Jazz 3,000 episodes took about half a minute on the phone. Not measured yet
  with SQLite.
- Trakt has no TMDB posters. They come with the dates, when Cinq asks TMDB for each saved title.

**Steps**

1. [x] Read the file, show what it would add, and add it. In Settings, under "Your lists"
2. [x] Try it on the phone, with a made-up export of real titles (25 December)
3. [ ] Try it with a real export
4. [ ] Ratings, from the same file: with phase 4
5. [x] Sign in with the device code, and read the account page by page
6. [x] Try that with a real account: 2,902 episodes, 4 movies and 30 titles were read, and nothing was skipped (25 December)
7. [x] A screen of its own in Settings, and a connection that stays until you disconnect
8. [x] Keep what was watched in sync, both ways
9. [ ] Try the sync with a real account
10. [ ] Maybe: sync the watchlist too. Trakt takes a title off its watchlist once it is watched, and Cinq must not follow
        that, because it only follows shows that are in a list. Free Trakt accounts are also limited in lists and titles.
11. [ ] Before the app is open to everyone: ask Trakt for Production access

Sources: [authentication](https://developer.trakt.tv/docs/authentication-oauth),
[PKCE](https://developer.trakt.tv/docs/pkce), [use policy](https://developer.trakt.tv/docs/api-use-policy),
[rate limits](https://developer.trakt.tv/docs/rate-limiting), [premium](https://developer.trakt.tv/docs/premium),
[creating an app](https://developer.trakt.tv/docs/create-an-app),
[two connected apps](https://github.com/trakt/trakt-api/discussions/943).

## Phase 4: rating, and passing it on

| Site            | Can Cinq send a rating?                                                           | What we can do                                                                            |
| --------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Trakt           | Yes, 1 to 10, movies, shows, seasons and episodes                                 | Send it, with the sign-in from phase 3                                                    |
| TMDB            | Yes, movies and shows, after the user approves a session                          | Send it. Optional                                                                         |
| Letterboxd      | Only with an API key, given on request. They refuse private and personal projects | Open the film (`letterboxd.com/tmdb/{id}`), and export a CSV that they import. Films only |
| IMDb            | No public way found. Their API sells data to read                                 | Open `imdb.com/title/{imdb_id}`                                                           |
| Rotten Tomatoes | No public way found. The developer site could not be opened                       | Open their search                                                                         |

Plan:

1. A `ratings` table in Jazz, one row per title (later also per episode), 1 to 10, shown as half stars. In phase 5 its read rule also lets in the people you share a list with.
2. "Rate on…" with links to the sites. `external_ids` already brings the IMDb id.
3. Keep them the same on Trakt, as a part of "Keep in sync". And import the ratings that are there.
4. Letterboxd export: `tmdbID,Title,Year,Rating10,WatchedDate`, at most 1 MB per file.
5. Ask Letterboxd for access once Cinq is public.

Sources: [Letterboxd API](https://letterboxd.com/api-beta/),
[Letterboxd import](https://letterboxd.com/about/importing-data/), [IMDb data](https://data.imdb.com/),
[TMDB rating](https://developer.themoviedb.org/reference/movie-add-rating),
[Trakt API code](https://github.com/trakt/trakt-api).

## Phase 5: sharing and community

**Goal:** a tester shares a list with a friend, and both add, watch and rate titles in it, online or offline. Private
lists keep working with no account.

This needs a server: see "Our own server, later" and phase 2, which is on hold. Its code is there, and the rules are in `packages/db/jazz/schema.ts`, tried against
a real Jazz server in `packages/db/test/jazz-permissions.test.ts`. What is left is invites, names and screens.

### A preview first, behind a flag

Asked for on 26 December 2026: see how sharing looks and works before deciding on a server.

- **Where:** the branch `sharing-preview`, cut from the branch with the season rows, because both change the Jazz schema and
  its migrations have to follow each other. It isn't merged until sharing is really coming.
- **Flag:** `EXPO_PUBLIC_SHARING=1`, for development builds only. Without it no button, screen or `cinq://join` link exists.
  Apple refuses apps with hidden features (guideline 2.3.1), so a store build never has it on, and the code stays on
  its branch until then.
- **Server:** the one we have, on the laptop (`pnpm dev:mobile`). Nothing is deployed or paid for. Sharing needs the accounts of
  phase 2, so step 9 there (a real sign-in on a phone) is tried along the way.

In this order, and each part can be looked at by itself:

1. The share sheet on a list: private or public, who is in it, and their role. The tables and rules exist
2. Invites: the `list_invites` table, the route that accepts a code, and the join screen
3. Shared lists in the Lists tab, next to your own, with who added a title
4. Names: the `profiles` table

What you watched is not part of the preview. **To decide after it:** whether sharing is worth a server, and which one.

### Who may do what

|                             | Owner | Editor | Viewer | Anyone else |
| --------------------------- | ----- | ------ | ------ | ----------- |
| See a private list          | yes   | yes    | yes    | no          |
| See a public list           | yes   | yes    | yes    | yes         |
| Add and remove titles       | yes   | yes    | no     | no          |
| Rename, delete, make public | yes   | no     | no     | no          |
| Invite and remove people    | yes   | no     | no     | no          |
| Leave                       | –     | yes    | yes    | –           |

What you watched, rated and muted is visible to nobody else, unless you share it with a list.

### Steps

1. **Names.** A `profiles` table (name, picture), readable by the people you share a list with
2. **Invites.** A `list_invites` table that no phone can read (`read: false`), with a role and an end date. A route in
   `apps/api` accepts a code in one `serializableTransaction`, as in Jazz's recipe. An editor or viewer joins that way
3. **Screens**
   - [ ] Your lists and shared ones together. `LibraryProvider` only reads your own, so shared lists use `useAll` on their
         own screen
   - [ ] Show the "sharing" screen of the introduction. It is built and hidden: add it to `FEATURE_STEPS`
   - [ ] Share sheet, join screen (`cinq://join/{code}`), members, leave a list
   - [ ] Who added a title, from `$createdBy`
   - [ ] What happened in the list, from `app.$history`
   - [ ] Say so when the server refused a change (`db.onMutationError`)
4. **Watched and rated, together.** A row that says "share this with that list", which the read rules of
   `watched_*` and `ratings` look at. First solve what is under "Our own server, later"
5. **Try it** with 5 to 10 people

### Queue

Roughly in this order.

1. Public lists by link. The rule exists. The web app can show them with Jazz's thin client, without installing Cinq
2. Push notifications for shared lists
3. Emoji reactions, "watched with"
4. Usernames, friends, finding people
5. Community lists: votes (a row per person, so nobody votes twice), follows, rankings
6. Nudges, trending

Before opening this to the public: a limit on titles per list, and reporting abuse.

### Open question

When someone leaves, the titles they added stay in the list. Keep it that way?

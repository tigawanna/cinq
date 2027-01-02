# Cinq: the data model

Approved on 1 January 2027, built and simulated the same day. It replaces everything about Jazz in [PLAN.md](PLAN.md).

- **Jazz is gone** from the app, the server and the packages. Nothing is copied over from it.
- **The phone** stores everything in SQLite. [event-sourced-sqlite](https://www.npmjs.com/package/event-sourced-sqlite) records
  every change to the lists, until our server has it.
- **The server** is a plain Worker with D1. It runs on a computer, and is not deployed. No screen uses it yet.

## The idea

Cinq is about **lists**. Everything else supports them.

| Kind of data  | What it is                               | Where it lives      | How it reaches your other phones     |
| ------------- | ---------------------------------------- | ------------------- | ------------------------------------ |
| **Lists**     | What you want to watch, and its ticks    | SQLite on the phone | Our Worker, once you have an account |
| **Tracked**   | Every episode and movie you have watched | SQLite on the phone | Trakt                                |
| **Catalogue** | Titles, episodes and dates from TMDB     | SQLite on the phone | It doesn't. Each phone fetches it    |

- The phone is always complete by itself. No account, no Trakt and no internet: everything still works.
- Each fact has **one** online home. Our server never stores episodes, and Trakt never gets your lists.

## Event log or tables?

**Use one table that does both jobs.** Each row is the newest state of one thing, with a number (`seq`) that goes up at
every change. A phone asks for "everything after number 120, 50 at a time", exactly as with an event log.

|                                    | Full event log               | Newest row with a `seq`          |
| ---------------------------------- | ---------------------------- | -------------------------------- |
| Get what is new                    | `seq > 120 LIMIT 50`         | the same                         |
| A friend opens a list of 50 titles | replays everything ever done | reads 50 rows                    |
| Tick, untick, tick                 | 3 rows, forever              | 1 row                            |
| A separate table for public lists  | needed sooner or later       | not needed: it is the same table |
| What you lose                      | nothing                      | the steps in between             |

We lose only the history of a row: we know that you watched it and when, not that you first unticked it. "Ann finished
Severance" still works, because the row has a status and a time.

So there is an event log **on the phone**, for what the server still has to hear, and newest rows **on the server**.

## On the phone

The tables are in `apps/mobile/src/data-access-layer/library/database/tables.ts`. Only `lists` and `list_items` are in the event log
(`SYNCED`). Triggers record every insert, update and delete there, in the same transaction, whoever makes it.

Ticking a movie is one transaction that changes:

1. `watched_movies`, with `trakt` empty: still to send to Trakt.
2. `status` of that movie in every list that has it.
3. The event log, by itself: two lists, two events.

A show in a list is `watching` after its first episode, and `watched` once every episode that is out was seen. Specials
don't count. The rules are in `progress/list-status.ts`.

One event, as the phone sends it:

```ts
{
  eventId: "0199…", collectionId: "list_items", type: "update",
  key: "watchlist/movie:603",
  payload: { title: "The Matrix", status: "watched", status_at: 1798827765625, … }, // the whole row
  previous: { title: "The Matrix", status: null, status_at: null, … },              // so we see what changed
  baseVersion: "seq:41",                                                            // the version it was made on
  timestamp: 1798827765700,
}
```

## Tracked and Trakt

**Not connected, or no internet:** you tick, it is saved, `trakt` stays null. That is the persistent mutation: it waits for
days or months. Connecting Trakt later sends everything that is waiting, in groups of 500.

**Why not TanStack's offline transactions for this:** that queue may send a change twice after a crash, and expects the
server to recognise the repeat. Trakt doesn't: it counts a second play. Our sync first looks at what Trakt has, and only
sends the rest. So `trakt/sync.ts` keeps its rules, and only its storage changes.

**A second phone without Trakt** gets your lists with their ticks, because those are in `list_items.status`. It doesn't get
single episodes. For that we ask people to connect Trakt, and don't build a second copy of it.

- A movie in a list shows as watched when this phone tracked it, **or** when the list says so.
- A phone only lowers a status after a real change: a tap, or news from Trakt. Never because it opened a list, or a phone
  that knows less would erase the ticks of the other.

**The Tracked tab** sits between Lists and Calendar, and groups by show and movie:

```sql
SELECT show_id, count(*) AS episodes, max(watched_at) AS last_watched
FROM watched_episodes WHERE trakt IS NOT 'removed'
GROUP BY show_id ORDER BY last_watched DESC;
```

- Empty and not connected: "Nothing tracked yet. Tick what you watch, or connect Trakt to bring in your history. Cinq then
  keeps both the same." with a **Connect Trakt** button.
- A Trakt import fills this tab. It no longer makes a "Watching" list, so your lists stay yours.
- Ticking doesn't put a title into a list either. Only you do that.
- The calendar and the alerts follow shows in your lists, and shows you are in the middle of: watched in the last two years,
  or you had seen everything that was out. Not when the show is over and you have seen it all.

## On the server: a Worker and D1

The tables are in `apps/api/migrations/0001_lists.sql`: `users`, `lists`, `list_items`, `friends`, `friend_invites` and `list_reads`.
**Only the owner changes a list.** The owner comes from the sign-in and is part of every key, so there is no request with which
one person can write in the list of another.

| Route                                | What it does                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `POST /v1/sync`                      | Up to 50 changes from your phone. Each gets its own answer                                       |
| `GET /v1/sync?since=`                | What your other phones changed, 50 at a time                                                     |
| `GET /v1/lists/friends`              | Friends' lists with how much is new, 50 friends at a time. Pinned ones are all on the first page |
| `GET /v1/lists/:uid/:listId?after=`  | One list, or what changed in it. A public one needs no account                                   |
| `PUT /v1/lists/:uid/:listId/read`    | You have seen it up to here, or pin it                                                           |
| `/v1/friends`, `/v1/friends/invites` | Your friends, invites (one person, 7 days), stop being friends                                   |
| `PUT /v1/account`                    | Starts your account, before lists of another one move to it                                      |
| `DELETE /v1/account`                 | Deletes everything we have of you                                                                |

### When two phones disagree

- **The newest change wins, per field.** Rename a list on one phone and make it public on the other: both happen.
- **Being in the list is a field too.** Ticking a movie never brings back one that you removed. Adding it again does.
- **A deleted list stays deleted,** with everything that another phone added to it in the meantime.
- **Clocks may be wrong.** A change made on our newest version always counts. A time in the future becomes now.
- **Sending twice does nothing.**
- **A phone belongs to one library.** After another person signs in, or the account was deleted, it stops and sends nothing.
  Cinq then asks: add these lists to your account, or start this phone again with the lists that are in your account.
- **Lists that move to another account become private.** They were shared with the friends of the last one.
- **Signing out keeps the lists on the phone,** and so does deleting the account. They only stop syncing.

### What you watched, on a phone without Trakt

Only the status of a title is in the lists. The other phone shows a movie as watched and a show as finished with that, in the
lists and the calendar, but not in Tracked and not per episode.

- Untick a movie on one phone, and it is unticked on the others too.
- A phone that knows more wins. Tick one episode on a phone without the history, and the next sync of the phone that has it makes the
  show finished again.

## What the simulation showed

`apps/mobile/test/sync` starts the real Worker in Cloudflare's own runtime with a local D1, and opens phones that run the
app's own code. It covers 17 cases for one person with several phones, 9 for signing in and other accounts, 13 for friends and privacy, 10 for the app's side of sharing, and a random test: three phones
with wrong clocks do 120 things each run, lose their connection and lose answers. After that all phones, the server and a friend who
only asked for what was new must have exactly the same. About 150 of those runs were done.

**What it found, now fixed:**

- A friend could miss a status for good, when "show what I watched" was switched on in the same request as a repeated change.
- The friends overview read every title of every list: 10,547 rows for 50 friends with 200 titles each. It is under 600 now.
- A phone with a slow clock could lose the second of two changes in a row. Seen in the event library before the test ran.

**What it costs,** counted by the local D1 for 1,000 titles:

| Action                        | Requests | Rows read | Rows written |
| ----------------------------- | -------- | --------- | ------------ |
| Open the app, nothing new     | 1        | 3         | 0            |
| Tick a movie                  | 3        | 16        | 4            |
| First sync of 1,000 titles    | 43       | 14,776    | 3,044        |
| The same on a second phone    | 21       | 1,065     | 0            |
| Delete a list of 1,000 titles | 43       | 27,327    | 3,044        |

The free plan allows 5 million rows read, 100,000 rows written and 100,000 requests a day. **Writing is the tightest:** about
33 people a day can bring in 1,000 titles, or people can tick 25,000 times. Over the limit, requests fail until midnight UTC, and
phones keep what they have to send. There is no bill.

**What I think of it:**

- **The model holds.** I would build on it as it is.
- **Get more than 50 at a time.** With 500 a second phone needs 3 requests instead of 21. The server allows it already
  (`limit=500`). Sending stays at 50.
- **A second phone without Trakt knows less.** See "What you watched, on a phone without Trakt". So the account card asks for it.
- **A change that is refused stays on that phone,** and the account card says how many there are. It only happens to rows that our
  own app can't make, such as a name of over 200 characters.

**Not known yet:** how fast this is on a phone and on a real network, and whether 50 changes stay within the 10 ms of
computing time that the free plan gives each request. A local Worker doesn't enforce that.

## Where TanStack DB fits

Between our tables and the screens. A collection reads SQLite, screens use `useLiveQuery`, and a tap shows at once.

```ts
export const createListItems = (db: SQLiteDatabase, queryClient: QueryClient) =>
  createCollection(
    queryCollectionOptions({
      queryKey: ["library", "list_items"],
      queryFn: () => db.getAllAsync<ListItem>("SELECT * FROM list_items"),
      queryClient,
      getKey: (item) => item.key,
      networkMode: "always", // it is on the phone, so also without internet
      staleTime: Infinity, // only our own writes change it
    }),
  );
```

TanStack also has a package that stores a collection in Expo's SQLite. I would not use it for lists and Tracked:

- Without an account this is the **only** copy of someone's lists. With our own tables we control every migration. In
  theirs, a local collection reports an error when its version changes.
- One tick changes three tables, and that has to be one transaction.
- Its published version names Expo SQLite 55 and 57. Cinq is on 58.

It would fit friends' lists, which are a copy of what the server has. They are plain TanStack Query for now, in memory only: without
a connection you don't see them after a restart.

## The screens

Steps 1, 2 and 3 are built. The tabs are **Discover, Lists, Tracked, Calendar, Settings**. Five is the most that Material
advises, so friends go inside Lists.

| Screen                     | What it is                                                                                                        | Step |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---- |
| **Tracked** (new tab)      | What you watched, grouped by show and movie, newest first. Empty: what it is for, and **Connect Trakt**           | 1    |
| **Lists** (changes)        | Each list shows how far you are: "3 of 12 watched"                                                                | 1    |
| **A list** (changes)       | What is left first, what you watched below it                                                                     | 1    |
| **Trakt** (changes)        | An import fills Tracked, and no longer makes a "Watching" list                                                    | 1    |
| **Introduction** (changes) | Starts with making a list. Trakt comes after it                                                                   | 1    |
| **Account** (changes)      | Sign in to have your lists on all your phones. Shows when they were last synced, and what couldn't be sent        | 2    |
| **Other account** (new)    | The lists on this phone belong to someone else: add them to this account, start again with its lists, or sign out | 2    |
| **Sharing** (new sheet)    | On a list: only me, or my friends. And "show what I've watched", off at first. Anyone with the link: step 4       | 3    |
| **Lists, "Friends"** (new) | Friends' lists with how many changes, pinned ones first. No titles yet. Empty: invite a friend                    | 3    |
| **A friend's list** (new)  | Read only. What is new is marked. Pin it, or add a title to a list of your own                                    | 3    |
| **Invite** (new sheet)     | A code for one person, to send in any app. It asks for your name first. A link needs the website: see below       | 3    |
| **Join** (new)             | "Ann wants to share lists with you", after typing the code. `/join?code=` is ready for a link                     | 3    |
| **Friends** (new)          | Who they are, and stop being friends                                                                              | 3    |
| **Public list** (web)      | A page for a public link, for people without Cinq                                                                 | 4    |

## The order

- [x] **SQLite in, Jazz out, the server and its simulation.** Not tried on a phone yet.
- [x] **1. Lists first:** the Tracked tab and the other screens of step 1 (1 January 2027). Needs no server. Seen in the
      simulator with a stand-in for SQLite, not on a phone yet.
- [x] **2. Accounts, built:** signing in, your lists on all your phones, another account on the same phone, a forgotten password
      (2 January 2027). Tried in the simulator with the local server and made-up people. It syncs while Cinq is open, not in the
      background. `EXPO_PUBLIC_ACCOUNTS` keeps it hidden in every build.
- [ ] **2. Accounts, live.** In this order:
  - [ ] Check in the Firebase console that signing in with email and password is on. Register `com.tigawanna.cinq.development` there
        to try it in a development build.
  - [ ] Two real phones with real sign-ins.
  - [ ] The website, the privacy policy and Play's data safety form say there is no Cinq account. Change them first. Play also asks
        for a web page where people can have their account deleted.
  - [ ] Deploy the Worker with D1, then set `EXPO_PUBLIC_ACCOUNTS` for the builds.
- [x] **3. Friends, built:** sharing a list, inviting with a code, joining, friends' lists with how much is new, pins, and who your
      friends are (2 January 2027). Tried in the simulator with the local server and a made-up friend. Hidden together with accounts.
- [ ] **3. Friends, live.** After step 2 is live:
  - [ ] Two real people who share a list, and take it back.
  - [ ] A link in the invite: a page on the website with the code and where to get Cinq, which opens `/join?code=` in the app.
  - [ ] The privacy policy and Play's data safety form: friends see your name, and the lists you share.
- [ ] **4. Public lists** on the web.

## To decide

| Question                              | My choice                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| Which tab does Cinq open on?          | Lists, once you have one. Now it is always Discover                            |
| Who can see a list marked "friends"?  | All your friends. Choosing people per list can come later, with one more table |
| Do friends see what you have watched? | Only if you turn it on for that list. Off at first                             |
| Can friends add to your list?         | No, as you said                                                                |
| Is an account needed?                 | Only for lists on several phones, and for friends                              |
| Name of the tab                       | "Tracked", because it also works without Trakt                                 |

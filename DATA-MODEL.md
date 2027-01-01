# Cinq: the data model without Jazz

Approved on 1 January 2027. It replaces the Jazz parts of [PLAN.md](PLAN.md). Step 1 of "The order" is built, and still has to
be tried on a phone. The tables that exist now are in `apps/mobile/src/data-access-layer/library/database/tables.ts`.

## The idea

Cinq is about **lists**. Everything else supports them.

| Kind of data  | What it is                                 | Where it lives                       | How it reaches your other phones    |
| ------------- | ------------------------------------------ | ------------------------------------ | ----------------------------------- |
| **Lists**     | What you want to watch, and its ticks      | SQLite on the phone                  | Our Worker, once you have an account |
| **Tracked**   | Every episode and movie you have watched   | SQLite on the phone                  | Trakt                               |
| **Catalogue** | Titles, episodes and dates from TMDB       | SQLite on the phone                  | It doesn't. Each phone fetches it   |

- The phone is always complete by itself. No account, no Trakt and no internet: everything still works.
- Each fact has **one** online home. Our server never stores episodes, and Trakt never gets your lists.

## Event log or tables?

**Use one table that does both jobs.** Each row is the newest state of one thing, with a number (`seq`) that goes up at
every change. A phone asks for "everything after number 120, 50 at a time", exactly as with an event log.

|                                    | Full event log                  | Newest row with a `seq`              |
| ---------------------------------- | ------------------------------- | ------------------------------------ |
| Get what is new                    | `seq > 120 LIMIT 50`            | the same                             |
| A friend opens a list of 50 titles | replays everything ever done    | reads 50 rows                        |
| Tick, untick, tick                 | 3 rows, forever                 | 1 row                                |
| A separate table for public lists  | needed sooner or later          | not needed: it is the same table     |
| What you lose                      | nothing                         | the steps in between                 |

We lose only the history of a row: we know that you watched it and when, not that you first unticked it. "Ann finished
Severance" still works, because the row has a status and a time.

## On the phone

Our own tables in `expo-sqlite`. Times are milliseconds, dates are `YYYY-MM-DD`.

```sql
CREATE TABLE lists (
  id TEXT PRIMARY KEY,                          -- a UUID made on the phone
  name TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private',   -- private | friends | public
  show_status INTEGER NOT NULL DEFAULT 0,       -- may others see what you have watched?
  created_at INTEGER NOT NULL,
  deleted_at INTEGER,
  edited_at INTEGER NOT NULL
);

CREATE TABLE list_items (
  list_id TEXT NOT NULL,
  media_type TEXT NOT NULL,                     -- movie | tv. Never an episode
  tmdb_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  poster_path TEXT,
  release_date TEXT,
  added_at INTEGER NOT NULL,
  status TEXT,                                  -- null | watching | watched
  status_at INTEGER,
  removed_at INTEGER,                           -- kept, so that other phones hear about it
  edited_at INTEGER NOT NULL,
  PRIMARY KEY (list_id, media_type, tmdb_id)
) WITHOUT ROWID;

CREATE TABLE watched_episodes (
  show_id INTEGER NOT NULL,
  season INTEGER NOT NULL,
  episode INTEGER NOT NULL,
  watched_at INTEGER NOT NULL,
  trakt TEXT,                                   -- null: still to send | sent | seen | removed: still to remove
  PRIMARY KEY (show_id, season, episode)
) WITHOUT ROWID;

CREATE TABLE watched_movies (
  tmdb_id INTEGER PRIMARY KEY,
  watched_at INTEGER NOT NULL,
  trakt TEXT
);

-- What our server still has to hear. One row per thing, however often it changed.
CREATE TABLE outbox (
  key TEXT PRIMARY KEY,                         -- list/<id> or item/<list>/<type>/<tmdb>
  rev INTEGER NOT NULL
) WITHOUT ROWID;
```

`muted_titles`, `settings` and the catalogue tables keep the columns they have now.

**What step 1 built of this.** All tables except `outbox`. The columns that only matter once lists leave the phone come with
step 4: `visibility`, `show_status`, `status`, `status_at`, `edited_at`, `deleted_at` and `removed_at`. Until then nothing would read
them, and adding a column is one line. On the first sign-in every list goes in the outbox once, with the status worked out from what
was watched. Two things differ from the SQL above:

- `list_items` also has `backdrop_path` and `vote_average`, because the app and the export file use them.
- `lists.name` can be empty: that is the default list, never renamed. Its id is `watchlist` on **every** phone, so the server has to
  tell lists apart by owner and id, or give that list a new id at the first sign-in.

**One row per episode again, instead of one per season.** The season rows were needed because 12,000 rows were slow in
Jazz. In SQLite, 12,000 episodes are 328 KB, and the summary per show takes 1.4 ms (measured on the laptop, not yet on a
phone). Trakt also works per episode, so this removes the five arrays that had to stay in step.

### Ticking something

One function and one transaction, so a tick can never be half saved:

```ts
type Tx = SQLiteDatabase;

export const markMovieWatched = (db: SQLiteDatabase, tmdbId: number, now: number) =>
  db.withExclusiveTransactionAsync(async (tx) => {
    // 1. Tracked. `trakt` is null, which means: still to send. Unticked and ticked again before a sync:
    //    Trakt still has it, so it must not be sent again.
    await tx.runAsync(
      `INSERT INTO watched_movies (tmdb_id, watched_at) VALUES (?, ?)
       ON CONFLICT DO UPDATE SET watched_at = excluded.watched_at, trakt = 'sent' WHERE trakt = 'removed'`,
      [tmdbId, now],
    );
    // 2. Every list that has it.
    await setItemStatus(tx, "movie", tmdbId, "watched", now);
  });

async function setItemStatus(tx: Tx, type: MediaType, tmdbId: number, status: ItemStatus, now: number) {
  const items = await tx.getAllAsync<{ list_id: string }>(
    `UPDATE list_items SET status = ?, status_at = ?, edited_at = ?
     WHERE media_type = ? AND tmdb_id = ? AND removed_at IS NULL RETURNING list_id`,
    [status, now, now, type, tmdbId],
  );
  // 3. Our server still has to hear about those.
  for (const { list_id } of items) await touch(tx, `item/${list_id}/${type}/${tmdbId}`);
}

const touch = (tx: Tx, key: string) =>
  tx.runAsync("INSERT INTO outbox VALUES (?, 1) ON CONFLICT DO UPDATE SET rev = rev + 1", [key]);
```

Ticking an episode does the same with `watched_episodes`, and sets the show to `watching`, or to `watched` when every
episode that is out has been seen.

## Tracked and Trakt

**Not connected, or no internet:** you tick, it is saved, `trakt` stays null. That is the persistent mutation: it waits for
days or months. Connecting Trakt later sends everything that is waiting, in groups of 500.

**Why not TanStack's offline transactions for this:** that queue may send a change twice after a crash, and expects the
server to recognise the repeat. Trakt doesn't: it counts a second play. Our sync first looks at what Trakt has, and only
sends the rest. So `trakt/sync.ts` keeps its rules, and only its storage changes.

**A second phone without Trakt** gets your lists with their ticks, because those are in `list_items.status`. It doesn't get
single episodes. For that we ask people to connect Trakt, and don't build a second copy of it.

- A movie in a list shows as watched when this phone tracked it, **or** when the list says so.
- A phone only writes a status after a real change: a tap, or news from Trakt. Never because it opened a list, or a phone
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
- The calendar follows shows in your lists, and shows you are in the middle of.

## On the server: a Worker and D1

```sql
CREATE TABLE users (
  uid TEXT PRIMARY KEY,                         -- from Firebase sign-in
  name TEXT NOT NULL,
  seq INTEGER NOT NULL DEFAULT 0                -- goes up with every change this person makes
) WITHOUT ROWID;

-- Two rows per friendship, one for each side.
CREATE TABLE friends (
  uid TEXT NOT NULL, friend_uid TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (uid, friend_uid)
) WITHOUT ROWID;

-- `lists` and `list_items` as on the phone, plus:
--   lists:       owner_uid, seq     index (owner_uid)
--   list_items:  seq                index (list_id, seq)

-- What a reader has seen of somebody's list, and whether they pinned it.
CREATE TABLE list_reads (
  uid TEXT NOT NULL, list_id TEXT NOT NULL, seen_seq INTEGER NOT NULL, pinned_at INTEGER,
  PRIMARY KEY (uid, list_id)
) WITHOUT ROWID;
```

**Only the owner changes a list.** So there are no conflicts between people, only between your own phones, and there the
newest edit wins.

### What the phone sends

Not "what happened" but "how it is now". Sending it twice does no harm.

```ts
type Change =
  | {
      type: "list";
      id: string;
      name: string;
      visibility: "private" | "friends" | "public";
      show_status: boolean;
      created_at: number;
      deleted_at: number | null;
      edited_at: number;
    }
  | {
      type: "item";
      list_id: string;
      media_type: "movie" | "tv";
      tmdb_id: number;
      title: string;
      poster_path: string | null;
      release_date: string | null;
      added_at: number;
      status: "watching" | "watched" | null;
      status_at: number | null;
      removed_at: number | null;
      edited_at: number;
    };
```

Your example, three movies of which you watch one:

| You do                | Sent                                                 | `seq`     |
| --------------------- | ---------------------------------------------------- | --------- |
| Make "Weekend"        | `{ type: "list", visibility: "friends", … }`         | 1         |
| Add three movies      | 3 × `{ type: "item", status: null, … }`              | 2, 3, 4   |
| Tick the first        | `{ type: "item", status: "watched", status_at, … }`  | 5         |

Trakt gets the tick too, from `watched_movies`. A friend who was at 4 asks for what came after, and gets one row.

| Route                         | What it does                                                        |
| ----------------------------- | ------------------------------------------------------------------- |
| `POST /v1/lists/push`         | Up to 50 changes from the outbox, all or nothing                     |
| `GET /v1/lists/pull?after=`   | Your own changes from your other phones, 50 at a time                |
| `GET /v1/friends/lists`       | Friends' lists with the number of changes. No titles yet             |
| `GET /v1/lists/:id?after=`    | One list, 50 at a time. Also for pinned and public lists             |
| `POST /v1/lists/:id/read`     | You have seen it up to here. Also pins it                            |

### Friends: counts first, titles when you tap

```sql
-- The overview: who has which list, and how much is new.
SELECT l.id, l.owner_uid, u.name AS owner_name, l.name, r.pinned_at,
  (SELECT count(*) FROM list_items i WHERE i.list_id = l.id AND i.seq > coalesce(r.seen_seq, 0)) AS changes
FROM friends f
CROSS JOIN lists l ON l.owner_uid = f.friend_uid
JOIN users u ON u.uid = l.owner_uid
LEFT JOIN list_reads r ON r.uid = f.uid AND r.list_id = l.id
WHERE f.uid = ?1 AND l.visibility <> 'private' AND l.deleted_at IS NULL;

-- One list, after the tap. This is the only place that decides who may read.
SELECT i.* FROM lists l JOIN list_items i ON i.list_id = l.id
WHERE l.id = ?2 AND l.deleted_at IS NULL AND i.seq > ?3
  AND (l.owner_uid = ?1 OR l.visibility = 'public'
    OR (l.visibility = 'friends' AND EXISTS (
      SELECT 1 FROM friends f WHERE f.uid = l.owner_uid AND f.friend_uid = ?1)))
ORDER BY i.seq LIMIT 51;
```

- When `show_status` is off, the Worker leaves out `status` and `status_at` for everyone but the owner.
- When you make a list private again, it is gone from the overview, and friends' phones delete their copy.
- Friends go inside the **Lists** tab, as "Mine" and "Friends". With Tracked there are already five tabs, the most that
  Material advises.

### What it costs

Measured on a local D1 with 1,000 friends, 3,000 lists and 150,000 titles:

| Action                               | Rows read | Rows written | Times a day on the free plan |
| ------------------------------------ | --------- | ------------ | ---------------------------- |
| Overview with 20 friends             | 281       | 0            | about 17,800                 |
| Overview with 1,000 friends          | 14,000    | 0            | about 350                    |
| The same, 50 friends at a time       | 700       | 0            | about 7,100                  |
| Open a list of 50 titles             | 53        | 0            | about 94,000                 |
| Open it again with 2 changes         | 5         | 0            | limited by requests instead  |
| Add or tick one title                | –         | 4            | 25,000                       |

Each number assumes nothing else uses the limit. The free plan allows 5 million rows read, 100,000 rows written and 100,000
requests a day. Over the limit, requests fail until midnight UTC. **There is no bill**, which was your worry with Firestore.

The same test also checked that a stranger can't read a friends list, a friend can't read a private one, a stranger can't
write, sending twice changes nothing, and an older edit doesn't replace a newer one.

**Durable Objects:** not needed. They are for live things, such as two people editing one list at the same moment.

## Where TanStack DB fits

Between our tables and the screens. A collection reads SQLite, screens use `useLiveQuery`, and a tap shows at once.

```ts
export const createListItems = (db: SQLiteDatabase, queryClient: QueryClient) =>
  createCollection(
    queryCollectionOptions({
      queryKey: ["library", "list_items"],
      queryFn: () => db.getAllAsync<ListItem>("SELECT * FROM list_items WHERE removed_at IS NULL"),
      queryClient,
      getKey: (item) => `${item.list_id}/${item.media_type}/${item.tmdb_id}`,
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

It is a good fit for friends' lists, which are a copy of what the server has and can be fetched again.

## The order

1. **SQLite in, and everything copied over from Jazz.** Built on 1 January 2027, not yet tried on a phone. This release still contains Jazz, which fails Google's 16 KB check, so
   it must be out **before 1 February 2027**.
2. **Jazz out.** About 20 MB smaller. Needs step 1 to have reached the testers.
3. **The Tracked tab**, and the Trakt import without the "Watching" list.
4. **Accounts, and your lists on all your phones:** push and pull, private lists only.
5. **Friends:** invites, the overview, pins. Then public lists.

Steps 1 to 3 need no server.

## To decide

My choice is in the second column. Tell me what you want different.

| Question                                          | My choice                                                                                    |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Who can see a list marked "friends"?              | All your friends. Choosing people per list can come later, with one more table                |
| Do friends see what you have watched?             | Only if you turn it on for that list. Off at first                                            |
| Can friends add to your list?                     | No, as you said. This replaces the editors from the earlier plan                              |
| Is an account needed?                             | Only for lists on several phones, and for friends                                             |
| Keep the steps in between, as a real event log?   | No. It can be added later as an extra table without changing these                            |
| Name of the tab                                   | "Tracked", because it also works without Trakt                                                |

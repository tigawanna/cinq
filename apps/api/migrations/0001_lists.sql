-- What people keep in Cinq: their lists, and who may see them. The model is explained in DATA-MODEL.md.
-- Times are milliseconds since epoch.

CREATE TABLE users (
  uid TEXT PRIMARY KEY,                         -- from Firebase
  name TEXT NOT NULL,
  -- Made with the row. A phone that gets another one than before stops: it is someone else's library.
  library_id TEXT NOT NULL,
  -- Goes up with every change to this person's lists. It is also what keeps two phones from writing at once.
  seq INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE lists (
  owner_uid TEXT NOT NULL,
  id TEXT NOT NULL,                             -- made on a phone. 'watchlist' is everybody's first one
  name TEXT,                                    -- null: the default list, never renamed
  visibility TEXT NOT NULL CHECK (visibility IN ('private', 'friends', 'public')),
  show_status INTEGER NOT NULL,                 -- may others see what the owner has watched?
  created_at INTEGER NOT NULL,
  item_count INTEGER NOT NULL DEFAULT 0,        -- so that an overview doesn't have to read every title
  edited TEXT NOT NULL,                         -- JSON: when each field was last changed. See merge.ts
  is_deleted INTEGER NOT NULL,                  -- kept, so that other phones hear about it
  last_event TEXT,                              -- the phone's edit that made this version. Null: we changed it
  seq INTEGER NOT NULL,
  PRIMARY KEY (owner_uid, id)
) WITHOUT ROWID;
CREATE INDEX lists_by_seq ON lists (owner_uid, seq);

CREATE TABLE list_items (
  owner_uid TEXT NOT NULL,
  key TEXT NOT NULL,                            -- list_id/media_type:tmdb_id
  list_id TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
  tmdb_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  release_date TEXT,
  vote_average REAL,
  added_at INTEGER NOT NULL,
  status TEXT CHECK (status IN ('watching', 'watched')),
  status_at INTEGER,
  edited TEXT NOT NULL,
  is_deleted INTEGER NOT NULL,
  last_event TEXT,
  seq INTEGER NOT NULL,                         -- the last change, for the owner's phones
  shared_seq INTEGER NOT NULL,                  -- the last change that others can see
  PRIMARY KEY (owner_uid, key)
) WITHOUT ROWID;
CREATE INDEX list_items_by_seq ON list_items (owner_uid, seq);
CREATE INDEX list_items_by_list ON list_items (owner_uid, list_id, shared_seq);

-- Two rows for each friendship, one for each side.
CREATE TABLE friends (
  uid TEXT NOT NULL,
  friend_uid TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (uid, friend_uid)
) WITHOUT ROWID;

CREATE TABLE friend_invites (
  code TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX friend_invites_by_uid ON friend_invites (uid);

-- How far someone has read another person's list, and whether they pinned it.
CREATE TABLE list_reads (
  uid TEXT NOT NULL,
  owner_uid TEXT NOT NULL,
  list_id TEXT NOT NULL,
  seen_seq INTEGER NOT NULL,
  pinned_at INTEGER,
  PRIMARY KEY (uid, owner_uid, list_id)
) WITHOUT ROWID;
CREATE INDEX list_reads_by_owner ON list_reads (owner_uid);

-- Never holds a row: inserting one fails, which rolls back the batch it is in.
CREATE TABLE guard (ok INTEGER CHECK (ok = 0));

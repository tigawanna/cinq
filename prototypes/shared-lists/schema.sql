-- Canonical state ------------------------------------------------------------

CREATE TABLE lists (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('shared', 'community')),
  name TEXT NOT NULL,
  owner_uid TEXT NOT NULL,
  follower_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE members (
  list_id TEXT NOT NULL,
  uid TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  PRIMARY KEY (list_id, uid)
) WITHOUT ROWID;

CREATE TABLE invites (
  code TEXT PRIMARY KEY,
  list_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
  created_by TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- Replication ----------------------------------------------------------------

-- The current full row of everything that is copied onto phones.
-- `list_id` rows go to every member; rows without one go to one person only.
CREATE TABLE rows (
  collection TEXT NOT NULL,
  key TEXT NOT NULL,
  list_id TEXT,
  uid TEXT,
  payload TEXT NOT NULL,
  PRIMARY KEY (collection, key)
) WITHOUT ROWID;
CREATE INDEX rows_by_list ON rows (list_id) WHERE list_id IS NOT NULL;

-- What each person's phones should hold, and when that last changed.
-- One line per (person, row), so it never needs compacting: it is a pointer into
-- `rows`, and pulling from 0 yields exactly the current state.
CREATE TABLE feed (
  uid TEXT NOT NULL,
  collection TEXT NOT NULL,
  key TEXT NOT NULL,
  seq INTEGER NOT NULL,
  event_id TEXT NOT NULL,
  op TEXT NOT NULL CHECK (op IN ('put', 'delete')),
  PRIMARY KEY (uid, collection, key)
) WITHOUT ROWID;
CREATE INDEX feed_by_seq ON feed (uid, seq);

CREATE TABLE clock (id INTEGER PRIMARY KEY CHECK (id = 1), seq INTEGER NOT NULL);
INSERT INTO clock VALUES (1, 0);

-- Makes a retried push a no-op. Can be pruned by age.
CREATE TABLE receipts (event_id TEXT PRIMARY KEY, uid TEXT NOT NULL, seq INTEGER NOT NULL) WITHOUT ROWID;

-- Inserting here always fails, which rolls back the batch. See `requireRole`.
CREATE TABLE guard (ok INTEGER CHECK (ok = 0));

-- Community lists: read over the network, never copied to phones --------------

CREATE TABLE community_items (
  list_id TEXT NOT NULL,
  title_key TEXT NOT NULL,
  title TEXT NOT NULL,
  added_by TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  votes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (list_id, title_key)
) WITHOUT ROWID;
CREATE INDEX community_items_top ON community_items (list_id, votes DESC);
CREATE INDEX community_items_daily ON community_items (list_id, added_by, added_at);

CREATE TABLE votes (
  list_id TEXT NOT NULL,
  title_key TEXT NOT NULL,
  uid TEXT NOT NULL,
  PRIMARY KEY (list_id, title_key, uid)
) WITHOUT ROWID;
CREATE TRIGGER vote_added AFTER INSERT ON votes BEGIN
  UPDATE community_items SET votes = votes + 1 WHERE list_id = NEW.list_id AND title_key = NEW.title_key;
END;
CREATE TRIGGER vote_removed AFTER DELETE ON votes BEGIN
  UPDATE community_items SET votes = votes - 1 WHERE list_id = OLD.list_id AND title_key = OLD.title_key;
END;

CREATE TABLE follows (
  list_id TEXT NOT NULL,
  uid TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (list_id, uid)
) WITHOUT ROWID;
CREATE TRIGGER follow_added AFTER INSERT ON follows BEGIN
  UPDATE lists SET follower_count = follower_count + 1 WHERE id = NEW.list_id;
END;
CREATE TRIGGER follow_removed AFTER DELETE ON follows BEGIN
  UPDATE lists SET follower_count = follower_count - 1 WHERE id = OLD.list_id;
END;

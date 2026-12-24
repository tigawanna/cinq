-- Who is in which shared list. Decides every permission.
CREATE TABLE members (
  list_id TEXT NOT NULL,
  uid TEXT NOT NULL,
  -- Nobody is a 'viewer' yet. Allowing it later would mean rebuilding the table.
  role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  PRIMARY KEY (list_id, uid)
) WITHOUT ROWID;

CREATE TABLE invites (
  code TEXT PRIMARY KEY,
  list_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX invites_by_list ON invites (list_id);

-- The current version of every row that is copied to the phones of a list's members.
CREATE TABLE rows (
  collection TEXT NOT NULL,
  key TEXT NOT NULL,
  list_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (collection, key)
) WITHOUT ROWID;
CREATE INDEX rows_by_list ON rows (list_id);

-- What each person's phones should hold, and when that last changed. One line per
-- person and row, so it does not grow with edits: a pull from 0 is the current state.
CREATE TABLE feed (
  uid TEXT NOT NULL,
  collection TEXT NOT NULL,
  key TEXT NOT NULL,
  seq INTEGER NOT NULL,
  op TEXT NOT NULL CHECK (op IN ('put', 'delete')),
  PRIMARY KEY (uid, collection, key)
) WITHOUT ROWID;
CREATE INDEX feed_by_seq ON feed (uid, seq);

-- `database_id` lets a phone notice that it is talking to another or a reset database.
CREATE TABLE clock (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  seq INTEGER NOT NULL,
  database_id TEXT NOT NULL
);
INSERT INTO clock VALUES (1, 0, lower(hex(randomblob(16))));

-- Makes a repeated push harmless. Can be pruned by age.
CREATE TABLE receipts (
  event_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  seq INTEGER NOT NULL,
  created_at INTEGER NOT NULL
) WITHOUT ROWID;

-- Never holds a row: inserting one fails, which rolls back the batch it is in.
CREATE TABLE guard (ok INTEGER CHECK (ok = 0));

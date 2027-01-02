/** Who is friends with whom. Online only, because it decides what others may see. */
import type { Friend, FriendInvite } from "../contract";
import { first, guard, isConstraintError } from "../lib/database";
import type { AuthUser, SqlDatabaseLike } from "../lib/env";
import { badRequest, notFound } from "../lib/errors";
import { displayName } from "../lists/push";

const INVITE_DAYS = 7;
/** Without 0, O, 1 and I, which look alike. 32 characters, so a byte picks one evenly. */
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => CODE_ALPHABET[byte % 32]).join(
    "",
  );

/** Their friends see this name, also before they have a list. */
const putUser = (db: SqlDatabaseLike, user: AuthUser) =>
  db
    .prepare("INSERT INTO users VALUES (?, ?, ?, 0) ON CONFLICT DO UPDATE SET name = excluded.name")
    .bind(user.uid, displayName(user), crypto.randomUUID());

/** Starts an account without a change to store. */
export const createAccount = (db: SqlDatabaseLike, user: AuthUser) => db.batch([putUser(db, user)]);

/** Each code is for one person. */
export async function createInvite(db: SqlDatabaseLike, user: AuthUser): Promise<FriendInvite> {
  const code = newCode();
  const now = Date.now();
  const expiresAt = now + INVITE_DAYS * 86_400_000;
  await db.batch([
    putUser(db, user),
    db.prepare("DELETE FROM friend_invites WHERE uid = ? AND expires_at <= ?").bind(user.uid, now),
    db.prepare("INSERT INTO friend_invites VALUES (?, ?, ?)").bind(code, user.uid, expiresAt),
  ]);
  return { code, expiresAt };
}

export async function readInvite(db: SqlDatabaseLike, code: string): Promise<Friend> {
  const friend = await first<Friend>(
    db,
    db
      .prepare(
        `SELECT u.uid, u.name FROM friend_invites i JOIN users u ON u.uid = i.uid WHERE i.code = ? AND i.expires_at > ?`,
      )
      .bind(code, Date.now()),
  );
  if (!friend) throw notFound("This invite was used or has expired");
  return friend;
}

export async function acceptInvite(
  db: SqlDatabaseLike,
  user: AuthUser,
  code: string,
): Promise<Friend> {
  const friend = await readInvite(db, code);
  if (friend.uid === user.uid) throw badRequest("This is your own invite");
  const now = Date.now();
  try {
    await db.batch([
      // Two people can open the same code at once. Only one of them gets it.
      guard(db, "EXISTS (SELECT 1 FROM friend_invites WHERE code = ?)", code),
      db.prepare("DELETE FROM friend_invites WHERE code = ?").bind(code),
      putUser(db, user),
      db
        .prepare("INSERT INTO friends VALUES (?1, ?2, ?3), (?2, ?1, ?3) ON CONFLICT DO NOTHING")
        .bind(user.uid, friend.uid, now),
    ]);
  } catch (error) {
    if (!isConstraintError(error)) throw error;
    throw notFound("This invite was used or has expired");
  }
  return friend;
}

export async function readFriends(db: SqlDatabaseLike, user: AuthUser): Promise<Friend[]> {
  const [friends] = await db.batch<Friend>([
    db
      .prepare(
        "SELECT u.uid, u.name FROM friends f JOIN users u ON u.uid = f.friend_uid WHERE f.uid = ? ORDER BY u.name, u.uid",
      )
      .bind(user.uid),
  ]);
  return friends!.results;
}

/** For both of them, at once. Asking twice is fine. */
export async function removeFriend(db: SqlDatabaseLike, user: AuthUser, friendUid: string) {
  const pair = [user.uid, friendUid];
  await db.batch([
    db
      .prepare(
        "DELETE FROM friends WHERE (uid = ?1 AND friend_uid = ?2) OR (uid = ?2 AND friend_uid = ?1)",
      )
      .bind(...pair),
    db
      .prepare(
        "DELETE FROM list_reads WHERE (uid = ?1 AND owner_uid = ?2) OR (uid = ?2 AND owner_uid = ?1)",
      )
      .bind(...pair),
  ]);
}

/**
 * Removes everything we have of someone. A phone of theirs that is still signed in can't bring it back: the
 * library it belongs to is gone.
 */
export async function deleteAccount(db: SqlDatabaseLike, user: AuthUser) {
  await db.batch([
    ...["list_items", "lists"].map((table) =>
      db.prepare(`DELETE FROM ${table} WHERE owner_uid = ?`).bind(user.uid),
    ),
    db.prepare("DELETE FROM list_reads WHERE uid = ?1 OR owner_uid = ?1").bind(user.uid),
    db
      .prepare(
        "DELETE FROM friends WHERE uid IN (SELECT friend_uid FROM friends WHERE uid = ?1) AND friend_uid = ?1",
      )
      .bind(user.uid),
    db.prepare("DELETE FROM friends WHERE uid = ?").bind(user.uid),
    db.prepare("DELETE FROM friend_invites WHERE uid = ?").bind(user.uid),
    db.prepare("DELETE FROM users WHERE uid = ?").bind(user.uid),
  ]);
}

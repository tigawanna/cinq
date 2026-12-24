/** Who is in a list. Online only, because it decides what anyone may see. */
import {
  memberKey,
  type InvitePreviewResponse,
  type InviteResponse,
  type SharedListMember,
} from "../contract";
import type { AuthUser, SqlDatabaseLike, SqlStatementLike } from "../lib/env";
import { ApiError, badRequest, forbidden, notFound } from "../lib/errors";
import { displayName } from "./push";
import { bumpClock, guard, isConstraintError, replicate, resendList } from "./statements";

/** Every edit is written once per member, so this also limits what an edit costs. */
export const MAX_MEMBERS = 20;
const INVITE_DAYS = 7;
/** Without 0, O, 1 and I, which look alike. 32 characters, so a byte picks one evenly. */
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => CODE_ALPHABET[byte % 32]).join(
    "",
  );

async function first<T>(db: SqlDatabaseLike, statement: SqlStatementLike) {
  const [result] = await db.batch<T>([statement]);
  return result!.results[0];
}

/** Runs a batch whose guards may fail because the list changed a moment ago. */
async function write(db: SqlDatabaseLike, statements: SqlStatementLike[]) {
  try {
    await db.batch(statements);
  } catch (error) {
    if (!isConstraintError(error)) throw error;
    throw new ApiError(409, "conflict", "The list just changed, try again");
  }
}

async function roleOf(db: SqlDatabaseLike, listId: string, uid: string) {
  const member = await first<{ role: string }>(
    db,
    db.prepare("SELECT role FROM members WHERE list_id = ? AND uid = ?").bind(listId, uid),
  );
  return member?.role;
}

/** People who are not in a list can't tell that it exists. */
async function requireOwner(db: SqlDatabaseLike, listId: string, user: AuthUser) {
  const role = await roleOf(db, listId, user.uid);
  if (!role) throw notFound("No such list");
  if (role !== "owner") throw forbidden("Only the owner can do this");
}

export async function createInvite(
  db: SqlDatabaseLike,
  user: AuthUser,
  listId: string,
): Promise<InviteResponse> {
  await requireOwner(db, listId, user);
  const code = newCode();
  const expiresAt = Date.now() + INVITE_DAYS * 86_400_000;
  await write(db, [
    guard(db, "EXISTS (SELECT 1 FROM members WHERE list_id = ?)", listId),
    db.prepare("INSERT INTO invites VALUES (?, ?, ?)").bind(code, listId, expiresAt),
  ]);
  return { code, expiresAt };
}

export async function previewInvite(
  db: SqlDatabaseLike,
  user: AuthUser,
  code: string,
): Promise<InvitePreviewResponse> {
  const found = await first<Omit<InvitePreviewResponse, "isMember"> & { isMember: number }>(
    db,
    db
      .prepare(
        `SELECT i.list_id AS listId, l.payload ->> 'name' AS listName, o.payload ->> 'name' AS ownerName,
           (SELECT count(*) FROM members m WHERE m.list_id = i.list_id) AS memberCount,
           EXISTS (SELECT 1 FROM members m WHERE m.list_id = i.list_id AND m.uid = ?) AS isMember
         FROM invites i
         JOIN rows l ON l.collection = 'lists' AND l.key = i.list_id
         JOIN rows o ON o.collection = 'members' AND o.key = i.list_id || '/' || (l.payload ->> 'owner_uid')
         WHERE i.code = ? AND i.expires_at > ?`,
      )
      .bind(user.uid, code, Date.now()),
  );
  if (!found) throw notFound("This invite has expired or was cancelled");
  return { ...found, isMember: found.isMember === 1 };
}

export async function joinList(db: SqlDatabaseLike, user: AuthUser, code: string) {
  const { listId, memberCount, isMember } = await previewInvite(db, user, code);
  if (isMember) return { listId };
  if (memberCount >= MAX_MEMBERS) {
    throw new ApiError(409, "list_full", `A list can have ${MAX_MEMBERS} people`);
  }
  const member: SharedListMember = {
    key: memberKey(listId, user.uid),
    list_id: listId,
    uid: user.uid,
    name: displayName(user),
    role: "editor",
  };
  await write(db, [
    // Deleting the list or removing someone cancels its invites.
    guard(db, "EXISTS (SELECT 1 FROM invites WHERE code = ?)", code),
    guard(db, "(SELECT count(*) FROM members WHERE list_id = ?) < ?", listId, MAX_MEMBERS),
    db.prepare("INSERT INTO members VALUES (?, ?, ?)").bind(listId, user.uid, member.role),
    bumpClock(db, 1),
    ...replicate(db, [{ collection: "members", key: member.key, listId, row: member }]),
    ...resendList(db, { listId, uid: user.uid, op: "put" }),
  ]);
  return { listId };
}

/** The owner removes someone, or someone leaves. Their titles and ratings stay. */
export async function removeMember(
  db: SqlDatabaseLike,
  user: AuthUser,
  listId: string,
  uid: string,
) {
  const isLeaving = uid === user.uid;
  if (!isLeaving) await requireOwner(db, listId, user);
  const role = await roleOf(db, listId, uid);
  if (!role) throw notFound(isLeaving ? "No such list" : "They are not in this list");
  if (role === "owner") throw badRequest("The owner can delete the list, but not leave it");

  await write(db, [
    // First, while they are still a member, so their phones are told.
    ...resendList(db, { listId, uid, op: "delete" }),
    db.prepare("DELETE FROM members WHERE list_id = ? AND uid = ?").bind(listId, uid),
    bumpClock(db, 1),
    ...replicate(db, [{ collection: "members", key: memberKey(listId, uid), listId, row: null }]),
    // Someone who was removed may still have the code.
    ...(isLeaving ? [] : [db.prepare("DELETE FROM invites WHERE list_id = ?").bind(listId)]),
  ]);
}

/** Deletes the list for everyone in it. */
export async function deleteList(db: SqlDatabaseLike, user: AuthUser, listId: string) {
  await requireOwner(db, listId, user);
  await write(db, [
    ...resendList(db, { listId, op: "delete" }),
    ...["rows", "members", "invites"].map((table) =>
      db.prepare(`DELETE FROM ${table} WHERE list_id = ?`).bind(listId),
    ),
  ]);
}

import { apiPaths, type Friend, type FriendInvite, type FriendListsResponse, type ReadListResponse, type SharedListItem } from "@cinq/api/contract";
import { apiDelete, apiGet, apiPost, apiPut } from "@/data-access-layer/api/client";

/** Everything about friends is on the server only, because it decides who may see what. */

export const readFriends = (signal?: AbortSignal) =>
  apiGet<{ friends: Friend[] }>(apiPaths.friends(), { signal }).then((answer) => answer.friends);

/** For both of you. */
export const removeFriend = (uid: string) => apiDelete<void>(apiPaths.friend(uid));

/** For one person. Another tap makes another one. */
export const createInvite = () => apiPost<FriendInvite>(apiPaths.friendInvites());

/** Who it is from. */
export const readInvite = (code: string, signal?: AbortSignal) => apiGet<Friend>(apiPaths.friendInvite(code), { signal });

export const acceptInvite = (code: string) => apiPost<Friend>(`${apiPaths.friendInvite(code)}/accept`);

/** Which lists your friends share and how much is new in each, without titles. Up to 50 friends at a time. */
export const readFriendLists = (after: string, signal?: AbortSignal) =>
  apiGet<FriendListsResponse>(apiPaths.friendLists(), { params: { after }, signal });

export interface ListRef {
  uid: string;
  listId: string;
}

/** A friend's list as far as this phone has it. */
export interface SharedList extends Pick<ReadListResponse, "list" | "reader" | "cursor"> {
  /** What changed last comes first. */
  items: SharedListItem[];
}

/** Gets a list, or only what changed after `known`, 50 titles at a time until it has all of it. */
export async function readSharedList({ uid, listId }: ListRef, known?: SharedList, signal?: AbortSignal): Promise<SharedList> {
  const items = new Map(known?.items.map((item) => [item.key, item]));
  let after = known?.cursor ?? 0;
  for (;;) {
    const page = await apiGet<ReadListResponse>(apiPaths.list(uid, listId), { params: { after }, signal });
    for (const key of page.removed) items.delete(key);
    for (const item of page.items) items.set(item.key, item);
    after = page.cursor;
    if (page.hasMore) continue;
    return { list: page.list, reader: page.reader, cursor: after, items: [...items.values()].sort((a, b) => b.seq - a.seq) };
  }
}

/** Remembers on the server, so for all your phones, up to where you have seen a list or that you pinned it. */
export const markList = ({ uid, listId, ...mark }: ListRef & { seen?: number; pinned?: boolean }) =>
  apiPut<void>(apiPaths.readMark(uid, listId), { body: mark });

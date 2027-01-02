import type { FriendList } from "@cinq/api/contract";

const keyOf = (list: FriendList) => `${list.owner.uid}/${list.id}`;

/** Every list once: what you pinned first, then what has something new, then by friend. */
export function sortFriendLists(lists: readonly FriendList[]): FriendList[] {
  // A later page can have a pinned list that the first one had already.
  const once = [...new Map(lists.map((list) => [keyOf(list), list])).values()];
  return once.sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      Number(b.changes > 0) - Number(a.changes > 0) ||
      a.owner.name.localeCompare(b.owner.name) ||
      (a.name ?? "").localeCompare(b.name ?? "") ||
      keyOf(a).localeCompare(keyOf(b)),
  );
}

/** As people read it out or type it: without the dash, in any case. Null when it can't be one. */
export function toInviteCode(text: string): string | null {
  const code = text.toUpperCase().replace(/[\s-]/g, "");
  return /^[2-9A-Z]{8}$/.test(code) ? code : null;
}

export const showInviteCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** Rows as they sit on the phone. Every key says who is allowed to write it. */

export type Role = "owner" | "editor" | "viewer";

export interface SharedList {
  id: string;
  name: string;
  owner_uid: string;
  created_at: number;
}

/** Key `${list_id}/${uid}`. Written by the server only. */
export interface Member {
  key: string;
  list_id: string;
  uid: string;
  role: Role;
}

/** Key `${list_id}/${title_key}`. Added or removed, never edited, so edits can't clash. */
export interface SharedItem {
  key: string;
  list_id: string;
  title_key: string;
  title: string;
  added_by: string;
  added_at: number;
}

/** Key `${list_id}/${title_key}/${uid}`. One person's watch, rating and emojis in one list. */
export interface Mark {
  key: string;
  list_id: string;
  title_key: string;
  uid: string;
  watched_at: number | null;
  rating: number | null;
  emojis: string;
  /** The server sends each of these members a notice to confirm. */
  watched_with: string[];
}

/** The Activity inbox. Written by the server; you can only change `status`. */
export interface Notice {
  id: string;
  uid: string;
  kind: "watched_with";
  from_uid: string;
  list_id: string;
  title_key: string;
  status: "unread" | "done" | "declined";
}

/** Key `${uid}/${list_id}/${title_key}`. */
export interface Vote {
  key: string;
  uid: string;
  list_id: string;
  title_key: string;
}

/** Key `${uid}/${list_id}`. */
export interface Follow {
  key: string;
  uid: string;
  list_id: string;
  name: string;
}

export const itemKey = (listId: string, titleKey: string) => `${listId}/${titleKey}`;
export const markKey = (listId: string, titleKey: string, uid: string) =>
  `${listId}/${titleKey}/${uid}`;
export const memberKey = (listId: string, uid: string) => `${listId}/${uid}`;
export const voteKey = (uid: string, listId: string, titleKey: string) =>
  `${uid}/${listId}/${titleKey}`;
export const followKey = (uid: string, listId: string) => `${uid}/${listId}`;

export const MAX_EMOJIS = 20;
export const DAILY_COMMUNITY_ADDS = 5;

const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
const EMOJI = new RegExp("^\\p{RGI_Emoji}$", "v");

export function isEmojiOnly(text: string): boolean {
  const graphemes = [...segmenter.segment(text)];
  return graphemes.length <= MAX_EMOJIS && graphemes.every(({ segment }) => EMOJI.test(segment));
}

import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "@react-native-firebase/firestore";
import type { MediaType } from "@/data-access-layer/tmdb/types";
import { getFirestoreDb } from "@/lib/react-native-firebase/firestore";
import type { MediaLike } from "@/types/unified-media";
import { getDisplayTitle, getReleaseDate } from "@/types/unified-media";

/**
 * A saved title. Stored at `users/{uid}/collection/{media_type}:{id}`, with
 * enough TMDB fields to draw a poster card without another request.
 */
export interface CollectionItem {
  key: string;
  id: number;
  media_type: MediaType;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string | null;
  vote_average: number | null;
  /** Milliseconds since epoch; null until the server timestamp lands. */
  added_at: number | null;
}

export class CollectionUnavailableError extends Error {
  constructor() {
    super("Your collection needs sign in, which isn't available in this build.");
    this.name = "CollectionUnavailableError";
  }
}

export function collectionKey(type: MediaType, id: number) {
  return `${type}:${id}`;
}

function collectionRef(uid: string) {
  const db = getFirestoreDb();
  if (!db) throw new CollectionUnavailableError();
  return collection(db, "users", uid, "collection");
}

function toItem(key: string, data: Record<string, unknown>): CollectionItem | null {
  const id = Number(data.id);
  const mediaType = data.media_type;
  if (!Number.isInteger(id) || (mediaType !== "movie" && mediaType !== "tv")) return null;
  const addedAt = data.added_at as { toMillis?: () => number } | null | undefined;
  return {
    key,
    id,
    media_type: mediaType,
    title: typeof data.title === "string" ? data.title : "Untitled",
    poster_path: typeof data.poster_path === "string" ? data.poster_path : null,
    backdrop_path: typeof data.backdrop_path === "string" ? data.backdrop_path : null,
    release_date: typeof data.release_date === "string" ? data.release_date : null,
    vote_average: typeof data.vote_average === "number" ? data.vote_average : null,
    added_at: addedAt?.toMillis?.() ?? null,
  };
}

export async function addToCollection(uid: string, item: MediaLike) {
  const key = collectionKey(item.media_type, item.id);
  await setDoc(doc(collectionRef(uid), key), {
    id: item.id,
    media_type: item.media_type,
    title: getDisplayTitle(item),
    poster_path: item.poster_path ?? null,
    backdrop_path: item.backdrop_path ?? null,
    release_date: getReleaseDate(item) ?? null,
    vote_average: item.vote_average ?? null,
    added_at: serverTimestamp(),
  });
}

export async function removeFromCollection(uid: string, type: MediaType, id: number) {
  await deleteDoc(doc(collectionRef(uid), collectionKey(type, id)));
}

/** Live list of saved titles, newest first. Returns the unsubscribe function. */
export function subscribeToCollection(
  uid: string,
  onItems: (items: CollectionItem[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    query(collectionRef(uid), orderBy("added_at", "desc")),
    (snapshot) => {
      const items: CollectionItem[] = [];
      snapshot.forEach((snap) => {
        const item = toItem(snap.id, snap.data({ serverTimestamps: "estimate" }) ?? {});
        if (item) items.push(item);
      });
      onItems(items);
    },
    onError,
  );
}

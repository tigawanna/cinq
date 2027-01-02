import type { Friend, FriendList, FriendListsResponse } from "@cinq/api/contract";
import {
  infiniteQueryOptions,
  mutationOptions,
  queryOptions,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { isApiError } from "@/data-access-layer/api/errors";
import { getDisplayName, setDisplayName } from "@/data-access-layer/auth/auth-api";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { prepareAccount } from "@/data-access-layer/library/account/account-session";
import { queryClient, type InvalidatesMeta } from "@/lib/tanstack/query/queryclient";
import {
  acceptInvite,
  createInvite,
  markList,
  readFriendLists,
  readFriends,
  readInvite,
  readSharedList,
  removeFriend,
  type ListRef,
  type SharedList,
} from "./friends-api";

/** `me` is in every key, so that the next person on this phone doesn't see the friends of the last one. */
const friendsKey = (me: string) => ["friends", me] as const;
const overviewKey = (me: string) => [...friendsKey(me), "lists"] as const;
const sharedListKey = (me: string, { uid, listId }: ListRef) => [...friendsKey(me), "list", uid, listId] as const;
const everything = { invalidates: [["friends"]] } satisfies InvalidatesMeta;

/** Who is signed in, or null. `available` is false in builds without accounts, which then have no friends either. */
export function useMe() {
  const { user, available } = useAuthUser();
  return { me: available ? (user?.uid ?? null) : null, available };
}

export const friendsQuery = (me: string) =>
  queryOptions({ queryKey: [...friendsKey(me), "people"], queryFn: ({ signal }) => readFriends(signal), staleTime: 30_000 });

export const friendListsQuery = (me: string) =>
  infiniteQueryOptions({
    queryKey: overviewKey(me),
    queryFn: ({ pageParam, signal }) => readFriendLists(pageParam, signal),
    initialPageParam: "",
    getNextPageParam: (page) => page.next,
    staleTime: 30_000,
  });

/** It is no longer shared: the overview shouldn't offer it until it is asked again. */
function hideList(client: QueryClient, me: string, { uid, listId }: ListRef) {
  client.setQueryData<InfiniteData<FriendListsResponse>>(
    overviewKey(me),
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          lists: page.lists.filter((list) => list.owner.uid !== uid || list.id !== listId),
        })),
      },
  );
}

export const sharedListQuery = (me: string, ref: ListRef) =>
  queryOptions({
    queryKey: sharedListKey(me, ref),
    queryFn: async ({ signal, client, queryKey }) => {
      try {
        return await readSharedList(ref, client.getQueryData<SharedList>(queryKey), signal);
      } catch (error) {
        if (isApiError(error) && error.isNotFound) hideList(client, me, ref);
        throw error;
      }
    },
    // It only asks for what changed.
    staleTime: 0,
  });

/** Not under `friendsKey`: joining refreshes all of that, and by then the code is used. */
export const inviteQuery = (me: string, code: string) =>
  queryOptions({ queryKey: ["friend-invite", me, code], queryFn: ({ signal }) => readInvite(code, signal), staleTime: 0 });

/** What your friends see as your name. */
export const myNameQuery = (me: string) =>
  queryOptions({ queryKey: [...friendsKey(me), "name"], queryFn: () => getDisplayName(), networkMode: "always", staleTime: 0 });

export const setNameMutation = () =>
  mutationOptions({
    mutationFn: async (name: string) => {
      await setDisplayName(name);
      // Otherwise friends see it after your next change to a list.
      await prepareAccount();
    },
    meta: everything,
  });
export const createInviteMutation = () => mutationOptions({ mutationFn: createInvite });
export const acceptInviteMutation = () => mutationOptions({ mutationFn: acceptInvite, meta: everything });
export const removeFriendMutation = () =>
  mutationOptions({ mutationFn: ({ uid }: Pick<Friend, "uid">) => removeFriend(uid), meta: everything });

/** Shows a mark at once, in the overview and in the list itself. */
function showMark(client: QueryClient, me: string, { uid, listId, seen, pinned }: Parameters<typeof markList>[0]) {
  const change = (list: FriendList): FriendList => {
    if (list.owner.uid !== uid || list.id !== listId) return list;
    return { ...list, changes: seen === undefined ? list.changes : 0, pinned: pinned ?? list.pinned };
  };
  client.setQueryData<InfiniteData<FriendListsResponse>>(
    overviewKey(me),
    (data) => data && { ...data, pages: data.pages.map((page) => ({ ...page, lists: page.lists.map(change) })) },
  );
  client.setQueryData<SharedList>(
    sharedListKey(me, { uid, listId }),
    (data) => data && { ...data, reader: { seen: seen ?? data.reader.seen, pinned: pinned ?? data.reader.pinned } },
  );
}

/** That you have seen a list. When it fails, the list just stays new. */
export const markSeenMutation = (me: string) =>
  mutationOptions({
    mutationFn: (input: ListRef & { seen: number }) => markList(input),
    onSuccess: (_answer, input) => showMark(queryClient, me, input),
  });

export const pinMutation = (me: string) =>
  mutationOptions({
    // One after the other, so that the last tap wins.
    scope: { id: "pin" },
    mutationFn: (input: ListRef & { pinned: boolean }) => markList(input),
    onMutate: (input) => showMark(queryClient, me, input),
    onError: () => queryClient.invalidateQueries({ queryKey: friendsKey(me) }),
  });

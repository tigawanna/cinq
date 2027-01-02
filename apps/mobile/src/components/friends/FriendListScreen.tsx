import type { SharedListItem } from "@cinq/api/contract";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TitleRow } from "@/components/progress/TitleRow";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { AppBar } from "@/components/shared/ui/AppBar";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { countTitles } from "@/components/watchlist/list-view-options";
import { BookmarkButton } from "@/components/watchlist/quick-add/BookmarkButton";
import { isApiError } from "@/data-access-layer/api/errors";
import type { ListRef, SharedList } from "@/data-access-layer/friends/friends-api";
import { markSeenMutation, pinMutation, sharedListQuery } from "@/data-access-layer/friends/queries";
import { DEFAULT_LIST_NAME } from "@/data-access-layer/library/lists";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { formatAgoInline } from "@/lib/format-ago";
import { t } from "@/locales/text";
import { Avatar } from "./Avatar";
import { FriendsProblem } from "./FriendsProblem";
import { usePullToRefresh } from "./use-pull-to-refresh";
import { useRefreshOnReturn } from "./use-refresh-on-return";

/** A friend's list. You can look, pin it, and put a title in a list of your own. Only they can change it. */
export function FriendListScreen({
  me,
  listRef,
  name,
  owner,
}: {
  me: string;
  listRef: ListRef;
  /** What the overview calls them, until the list is there. */
  name: string;
  owner: string;
}) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { data, error, refetch } = useQuery(sharedListQuery(me, listRef));
  useRefreshOnReturn(sharedListQuery(me, listRef).queryKey);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/lists"));

  let body: ReactNode;
  // Also when it was here before: they stopped sharing it.
  if (isApiError(error) && error.isNotFound) {
    body = (
      <EmptyScreen
        icon="lock"
        title={t("friends.listGone")}
        message={t("friends.listGoneHint")}
        actionLabel={t("friends.toFriends")}
        onAction={goBack}
      />
    );
  } else if (data) {
    body = <Titles me={me} listRef={listRef} data={data} isStale={error !== null} refetch={refetch} />;
  } else {
    body = error ? <FriendsProblem error={error} onRetry={() => void refetch()} /> : <LoadingScreen />;
  }
  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <AppBar title={data ? (data.list.name ?? DEFAULT_LIST_NAME) : name || owner} onBack={goBack} />
      {body}
    </View>
  );
}

/** What a mark says: what they did with the title, or that it is new in the list. */
function newsOf({ status }: SharedListItem) {
  if (status === "watched") return t("friends.nowWatched");
  return status === "watching" ? t("friends.nowWatching") : t("friends.newTitle");
}

function statusText({ status, status_at }: SharedListItem, owner: string) {
  if (status === null) return "";
  const ago = formatAgoInline(status_at ?? 0);
  return status === "watched" ? t("friends.watchedBy", { name: owner, ago }) : t("friends.watchingBy", { name: owner });
}

function Titles({
  me,
  listRef,
  data,
  isStale,
  refetch,
}: {
  me: string;
  listRef: ListRef;
  data: SharedList;
  isStale: boolean;
  refetch: () => Promise<unknown>;
}) {
  const { colors } = useAppTheme();
  const { bottom } = useSafeAreaInsets();
  const { list, items, reader, cursor } = data;
  const refreshControl = usePullToRefresh(refetch);
  const { mutate: markSeen } = useMutation(markSeenMutation(me));
  const { mutate: pin } = useMutation(pinMutation(me));
  // Where you were when you came in: opening it marks all of it as seen, and the marks have to stay for now.
  const [seenBefore] = useState(reader.seen);
  const { uid, listId } = listRef;
  const hasNews = cursor > reader.seen;
  useEffect(() => {
    if (hasNews) markSeen({ uid, listId, seen: cursor });
  }, [markSeen, uid, listId, cursor, hasNews]);

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.key}
      renderItem={({ item }) => {
        const media = { ...item, id: item.tmdb_id, release_date: item.release_date ?? undefined, vote_average: item.vote_average ?? undefined };
        // The first time everything would be.
        const isNew = seenBefore > 0 && item.seq > seenBefore;
        return (
          <TitleRow
            type={item.media_type}
            id={item.tmdb_id}
            title={item.title}
            posterPath={item.poster_path}
            status={isNew ? newsOf(item) : undefined}
            isStatusActive
            main={[item.release_date?.slice(0, 4), item.media_type === "tv" ? t("friends.show") : t("friends.movie")].filter(Boolean).join(" · ")}
            detail={statusText(item, list.owner.name)}
            trailing={<BookmarkButton media={media} />}
          />
        );
      }}
      contentContainerStyle={[contentWidth.rows, styles.rows, { paddingBottom: bottom + 24 }]}
      showsVerticalScrollIndicator={false}
      refreshControl={refreshControl}
      ListHeaderComponent={
        <View style={styles.header}>
          <Avatar name={list.owner.name} />
          <View style={styles.headerText}>
            <Text numberOfLines={1} style={[styles.owner, { color: colors.onSurface }]}>
              {list.owner.name}
            </Text>
            <Text style={[styles.facts, { color: isStale ? colors.error : colors.onSurfaceVariant }]}>
              {isStale ? t("friends.couldntRefresh") : countTitles(items.length)}
            </Text>
          </View>
          <Pressable
            onPress={() => pin({ uid, listId, pinned: !reader.pinned })}
            accessibilityRole="button"
            accessibilityState={{ selected: reader.pinned }}
            accessibilityLabel={reader.pinned ? t("friends.unpin") : t("friends.pin")}
            android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
            style={[styles.pin, { backgroundColor: reader.pinned ? colors.primary : colors.surfaceContainerHigh }]}
          >
            <AppIcon name="push_pin" size={18} color={reader.pinned ? colors.onPrimary : colors.onSurface} />
            <Text style={[styles.pinText, { color: reader.pinned ? colors.onPrimary : colors.onSurface }]}>
              {reader.pinned ? t("friends.pinned") : t("friends.pin")}
            </Text>
          </Pressable>
        </View>
      }
      ListEmptyComponent={
        <EmptyScreen icon="bookmark_border" title={t("friends.emptyList")} message={t("friends.emptyListHint", { name: list.owner.name })} />
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  rows: { flexGrow: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingBottom: 16 },
  headerText: { flex: 1, gap: 1 },
  owner: { fontSize: 16, fontWeight: "600" },
  facts: { fontSize: 13, lineHeight: 18 },
  pin: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 20,
    paddingLeft: 12,
    paddingRight: 16,
    overflow: "hidden",
  },
  pinText: { fontSize: 14, fontWeight: "600" },
});

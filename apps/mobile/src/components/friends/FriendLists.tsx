import type { FriendList } from "@cinq/api/contract";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useMemo, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { GridList } from "@/components/shared/ui/GridList";
import { useTabBarInset } from "@/components/shared/ui/TabBar";
import { useTabBarScroll } from "@/components/shared/ui/tab-bar-scroll";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { countTitles } from "@/components/watchlist/list-view-options";
import { sortFriendLists } from "@/data-access-layer/friends/friend-lists";
import { friendListsQuery, friendsQuery } from "@/data-access-layer/friends/queries";
import { DEFAULT_LIST_NAME } from "@/data-access-layer/library/lists";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth, useWindowSize } from "@/hooks/use-window-size";
import { t } from "@/locales/text";
import { Avatar } from "./Avatar";
import { FriendsProblem } from "./FriendsProblem";
import { useInvite } from "./use-invite";
import { usePullToRefresh } from "./use-pull-to-refresh";
import { useRefreshOnReturn } from "./use-refresh-on-return";

const GAP = 10;

/** The Friends half of the Lists tab, without an account: nobody can find you yet. */
export function FriendsSignedOut() {
  const router = useRouter();
  return (
    <EmptyScreen
      icon="group"
      tone="primary"
      title={t("friends.shareLists")}
      message={t("friends.signInHint")}
      actionLabel={t("common.signIn")}
      onAction={() => router.push("/signin")}
    />
  );
}

/** What your friends share: which lists, and how much is new in each. The titles come when you open one. */
export function FriendLists({ me }: { me: string }) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const bottomInset = useTabBarInset();
  const onScroll = useTabBarScroll(bottomInset);
  const { isWide, fontScale } = useWindowSize();
  const cardHeight = 28 + Math.ceil(Math.max(44, 42 * fontScale));
  const { data, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery(friendListsQuery(me));
  const refreshControl = usePullToRefresh(refetch);
  useRefreshOnReturn(friendListsQuery(me).queryKey);
  const lists = useMemo(() => sortFriendLists(data?.pages.flatMap((page) => page.lists) ?? []), [data]);
  const open = useCallback(
    ({ owner, id, name }: FriendList) =>
      router.push({
        pathname: "/friend-list/[uid]/[listId]",
        params: { uid: owner.uid, listId: id, name: name ?? DEFAULT_LIST_NAME, owner: owner.name },
      }),
    [router],
  );

  if (!data) return error ? <FriendsProblem error={error} onRetry={() => void refetch()} /> : <LoadingScreen />;
  if (lists.length === 0 && !hasNextPage) return <NoLists me={me} />;
  return (
    <GridList
      layout={{ columns: isWide ? 2 : 1, itemHeight: cardHeight, gap: GAP }}
      data={lists}
      onScroll={onScroll}
      keyExtractor={(list) => `${list.owner.uid}/${list.id}`}
      renderItem={(list) => <FriendListCard list={list} height={cardHeight} onOpen={open} />}
      onEndReached={() => (hasNextPage && !isFetchingNextPage ? void fetchNextPage() : undefined)}
      onEndReachedThreshold={0.5}
      refreshControl={refreshControl}
      contentContainerStyle={[contentWidth.page, styles.content, { paddingBottom: bottomInset }]}
      showsVerticalScrollIndicator={false}
      // Where the invite says it is, also for who has friends already.
      ListFooterComponent={
        <View style={styles.footer}>
          <ActionButton label={t("friends.enterCode")} variant="text" onPress={() => router.push("/join")} />
        </View>
      }
      ListHeaderComponent={
        error ? <Text style={[styles.stale, { color: colors.error }]}>{t("friends.couldntRefresh")}</Text> : undefined
      }
    />
  );
}

/** No friends, or friends who share nothing. */
function NoLists({ me }: { me: string }) {
  const router = useRouter();
  const friends = useQuery(friendsQuery(me));
  const { invite, dialog } = useInvite(me);
  let body: ReactNode;
  if (!friends.data) {
    body = friends.error ? <FriendsProblem error={friends.error} onRetry={() => void friends.refetch()} /> : <LoadingScreen />;
  } else {
    const isAlone = friends.data.length === 0;
    body = (
      <EmptyScreen
        icon="group"
        tone="primary"
        title={isAlone ? t("friends.noFriends") : t("friends.nothingShared")}
        message={isAlone ? t("friends.noFriendsHint") : t("friends.nothingSharedHint")}
        actionLabel={t("friends.inviteAFriend")}
        onAction={invite}
      >
        <ActionButton label={t("friends.enterCode")} variant="outlined" onPress={() => router.push("/join")} />
      </EmptyScreen>
    );
  }
  return (
    <>
      {body}
      {dialog}
    </>
  );
}

function FriendListCard({ list, height, onOpen }: { list: FriendList; height: number; onOpen: (list: FriendList) => void }) {
  const { colors } = useAppTheme();
  const name = list.name ?? DEFAULT_LIST_NAME;
  const facts = `${list.owner.name} · ${countTitles(list.count)}`;
  const news = list.changes > 0 ? t("friends.new", { number: list.changes > 99 ? "99+" : list.changes }) : "";
  return (
    <Pressable
      onPress={() => onOpen(list)}
      accessibilityRole="button"
      accessibilityLabel={[name, facts, news, list.pinned ? t("friends.pinned") : ""].filter(Boolean).join(", ")}
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      style={[styles.card, { height, backgroundColor: colors.surfaceContainerLow }]}
    >
      <Avatar name={list.owner.name} size={44} />
      <View style={styles.cardText}>
        <View style={styles.nameLine}>
          <Text numberOfLines={1} style={[styles.name, { color: colors.onSurface }]}>
            {name}
          </Text>
          {list.pinned ? <AppIcon name="push_pin" size={15} color={colors.onSurfaceVariant} /> : null}
        </View>
        <Text numberOfLines={1} style={[styles.facts, { color: colors.onSurfaceVariant }]}>
          {facts}
        </Text>
      </View>
      {news ? (
        <View style={[styles.news, { backgroundColor: colors.primary }]}>
          <Text style={[styles.newsText, { color: colors.onPrimary }]}>{news}</Text>
        </View>
      ) : null}
      <AppIcon name="chevron_right" size={24} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 4 },
  footer: { alignItems: "center", paddingTop: 4, paddingBottom: 12 },
  stale: { fontSize: 13, paddingHorizontal: 8 },
  card: { flexDirection: "row", alignItems: "center", gap: 14, paddingLeft: 14, paddingRight: 12, borderRadius: 20, overflow: "hidden" },
  cardText: { flex: 1, gap: 3 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { flexShrink: 1, fontSize: 16, fontWeight: "600" },
  facts: { fontSize: 13 },
  news: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  newsText: { fontSize: 12.5, fontWeight: "700" },
});

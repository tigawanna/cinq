import type { Person } from "@cinq/tmdb";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FlatList, Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { useTabBarScroll } from "@/components/shared/ui/tab-bar-scroll";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { ErrorScreen } from "@/components/state-screens/ErrorScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { toApiError } from "@/data-access-layer/tmdb/live-queries";
import { peopleQueryOptions } from "@/data-access-layer/tmdb/query-options";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { useStartAtTop } from "@/hooks/use-start-at-top";
import { t } from "@/locales/text";
import { useDiscoverStore } from "@/store/discover-store";
import { PersonPhoto } from "./PersonPhoto";

/** The people whose name matches. Tap one to see what they have been in. */
export function PeopleResults({ query }: { query: string }) {
  const bottomInset = useFloatingTabBarInset();
  const onScroll = useTabBarScroll(bottomInset);
  const setActor = useDiscoverStore((state) => state.setActor);
  const search = useQuery({
    ...peopleQueryOptions(query),
    // While you type on, the last names stay until the new ones are here.
    placeholderData: keepPreviousData,
  });
  const people = search.data ?? [];
  const listRef = useStartAtTop<FlatList<Person>>(query, !search.isPending && !search.isPlaceholderData);

  if (search.isPending || (search.isPlaceholderData && people.length === 0)) {
    return <LoadingScreen label={t("discover.searching", { query })} />;
  }
  if (search.isError && people.length === 0) {
    return <ErrorScreen error={toApiError(search.error)} onRetry={() => void search.refetch()} />;
  }
  return (
    <FlatList
      ref={listRef}
      data={people}
      keyExtractor={(person) => String(person.id)}
      onScroll={onScroll}
      renderItem={({ item }) => (
        <PersonRow
          person={item}
          onPress={() => {
            Keyboard.dismiss();
            setActor(item);
          }}
        />
      )}
      contentContainerStyle={[contentWidth.rows, { flexGrow: 1, paddingBottom: bottomInset }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListEmptyComponent={
        <EmptyScreen
          icon="person"
          title={t("discover.noOneMatches", { query })}
          message={t("discover.checkSpelling")}
        />
      }
    />
  );
}

function PersonRow({ person, onPress }: { person: Person; onPress: () => void }) {
  const { colors } = useAppTheme();
  const knownFor = person.known_for.join(", ");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={knownFor ? t("discover.knownFor", { name: person.name, titles: knownFor }) : person.name}
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      style={styles.row}
    >
      <PersonPhoto path={person.profile_path} size={56} />
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.onSurface }]}>
          {person.name}
        </Text>
        {knownFor ? (
          <Text numberOfLines={2} style={[styles.detail, { color: colors.onSurfaceVariant }]}>
            {knownFor}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 10 },
  text: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: "600" },
  detail: { fontSize: 13, lineHeight: 18 },
});

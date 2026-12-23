import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { RNChip } from "@/components/shared/ui/RNChip";
import { Spinner } from "@/components/shared/ui/Spinner";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { LANGUAGE_OPTIONS, MIN_VOTE_OPTIONS, SORT_OPTIONS } from "@/store/discover-store";
import { minVotesLabel, type DiscoverFiltersSheetProps } from "./DiscoverFiltersSheet.types";
import { useFilterDraft } from "./use-filter-draft";

/** iOS/web fallback: a plain RN modal sheet with the same filters. */
export function DiscoverFiltersSheet(props: DiscoverFiltersSheetProps) {
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onDismiss}>
      {props.visible ? <FiltersSheetContent {...props} /> : null}
    </Modal>
  );
}

function FiltersSheetContent({ type, feed, onApply, onDismiss }: DiscoverFiltersSheetProps) {
  const { colors } = useAppTheme();
  const { bottom } = useSafeAreaInsets();
  const { draft, genres, selectedGenres, setSort, toggleGenre, setLanguage, setMinVotes, reset } =
    useFilterDraft(type, feed);

  const section = (title: string) => (
    <Text style={[styles.section, { color: colors.onSurfaceVariant }]}>{title}</Text>
  );

  return (
    <>
      <Pressable style={[styles.backdrop, { backgroundColor: `${colors.scrim.slice(0, 7)}66` }]} onPress={onDismiss} />
      <View style={[styles.sheet, { backgroundColor: colors.surfaceContainerLow, paddingBottom: bottom + 16 }]}>
        <View style={[styles.handle, { backgroundColor: colors.onSurfaceVariant }]} />
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[styles.title, { color: colors.onSurface }]}>
            {type === "movie" ? "Filter movies" : "Filter shows"}
          </Text>
          {section("Sort by")}
          <View style={styles.flow}>
            {SORT_OPTIONS[type].map((o) => (
              <RNChip key={o.value} label={o.label} selected={draft.sort_by === o.value} onPress={() => setSort(o.value)} />
            ))}
          </View>
          {section("Genres")}
          {genres.isPending ? (
            <Spinner size="small" />
          ) : (
            <View style={styles.flow}>
              {(genres.data ?? []).map((g) => (
                <RNChip key={g.id} label={g.name} selected={selectedGenres.includes(g.id)} onPress={() => toggleGenre(g.id)} />
              ))}
            </View>
          )}
          {section("Original language")}
          <View style={styles.flow}>
            {LANGUAGE_OPTIONS.map((l) => (
              <RNChip
                key={l.value}
                label={l.label}
                selected={draft.with_original_language === l.value}
                onPress={() => setLanguage(l.value)}
              />
            ))}
          </View>
          {section("Minimum votes")}
          <View style={styles.flow}>
            {MIN_VOTE_OPTIONS.map((v) => (
              <RNChip key={v} label={minVotesLabel(v)} selected={draft.vote_count_gte === v} onPress={() => setMinVotes(v)} />
            ))}
          </View>
          <View style={styles.actions}>
            <ActionButton label="Reset" variant="outlined" onPress={reset} />
            <ActionButton
              label="Show results"
              onPress={() => {
                onApply(draft);
                onDismiss();
              }}
            />
          </View>
        </ScrollView>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { maxHeight: "85%", borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { alignSelf: "center", width: 32, height: 4, borderRadius: 2, marginTop: 12, opacity: 0.4 },
  content: { padding: 24, gap: 14 },
  title: { fontSize: 24, fontWeight: "500" },
  section: { fontSize: 14, fontWeight: "600" },
  flow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 12, marginTop: 8 },
});

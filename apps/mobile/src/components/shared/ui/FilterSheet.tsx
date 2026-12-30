import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { RNChip } from "@/components/shared/ui/RNChip";
import { Spinner } from "@/components/shared/ui/Spinner";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";
import { toRows, type FilterSection, type FilterSheetProps } from "./FilterSheet.types";

/** iOS/web fallback: a plain RN modal sheet with the same filters. */
export function FilterSheet({ title, sections, canReset, onReset, onDismiss }: FilterSheetProps) {
  const { colors } = useAppTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onDismiss}>
      <Pressable
        accessibilityLabel={t("filters.closeFilters")}
        style={[styles.backdrop, { backgroundColor: `${colors.scrim.slice(0, 7)}66` }]}
        onPress={onDismiss}
      />
      <View style={[styles.sheet, { backgroundColor: colors.surfaceContainerLow, paddingBottom: bottom + 16 }]}>
        <View style={[styles.handle, { backgroundColor: colors.onSurfaceVariant }]} />
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.onSurface }]}>{title}</Text>
            <ActionButton label={t("filters.reset")} variant="text" disabled={!canReset} onPress={onReset} />
          </View>
          {sections.map((section) => (
            <View key={section.title} style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.onSurfaceVariant }]}>{section.title}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rows}>
                <Options section={section} />
              </ScrollView>
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

function Options({ section }: { section: FilterSection }) {
  const { colors } = useAppTheme();
  if (section.state === "loading") return <Spinner size="small" />;
  if (section.state === "error") return <Text style={{ color: colors.error }}>{t("filters.couldntLoadThese")}</Text>;
  return toRows(section).map((row, index) => (
    <View key={index} style={styles.row}>
      {row.map(({ key, ...option }) => (
        <RNChip key={key} {...option} />
      ))}
    </View>
  ));
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { maxHeight: "85%", borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { alignSelf: "center", width: 32, height: 4, borderRadius: 2, marginTop: 12, opacity: 0.4 },
  content: { paddingVertical: 12, gap: 16 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 24,
    paddingRight: 12,
  },
  title: { fontSize: 22, fontWeight: "500" },
  section: { gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: "600", paddingHorizontal: 24 },
  rows: { flexDirection: "column", gap: 8, paddingHorizontal: 24 },
  row: { flexDirection: "row", gap: 8 },
});

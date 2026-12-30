import { StyleSheet, View } from "react-native";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { usePastedList } from "@/store/pasted-list-store";
import { MatchLines } from "./MatchLines";
import { PasteForm } from "./PasteForm";

/** Paste the list you kept in your notes, then pick the right title for each line. Goes on where you left off. */
export function PasteListScreen({ listId }: { listId?: string }) {
  const { colors } = useAppTheme();
  const hasLines = usePastedList((s) => s.lines.length > 0);
  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      {hasLines ? <MatchLines /> : <PasteForm listId={listId} />}
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });

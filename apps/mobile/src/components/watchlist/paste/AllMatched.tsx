import { useRouter } from "expo-router";
import { useEffect } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { StateLayout } from "@/components/state-screens/StateLayout";
import type { WatchlistSummary } from "@/data-access-layer/library/lists";
import { t } from "@/locales/text";
import { usePastedList } from "@/store/pasted-list-store";
import { countTitles } from "../list-view-options";

/** After the last line: how it went, and a way back to the ones that were skipped. */
export function AllMatched({ list }: { list: WatchlistSummary }) {
  const router = useRouter();
  const { lines, retrySkipped, forgetIfDone } = usePastedList();
  const skipped = lines.filter((line) => line.outcome !== "added");
  const added = lines.length - skipped.length;

  // On leaving. Undo and the skipped lines also close this, but then there are lines left.
  useEffect(() => forgetIfDone, [forgetIfDone]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <StateLayout
        icon={added > 0 ? "check" : "bookmark"}
        title={
          added > 0 ? t("paste.addedTo", { titles: countTitles(added), list: list.name }) : t("paste.nothingAdded")
        }
        message={
          skipped.length > 0
            ? t("paste.youSkipped", { titles: skipped.map((line) => line.title).join(", ") })
            : t("paste.thatWasYourWholeList")
        }
      >
        <ActionButton
          label={t("paste.openList")}
          onPress={() => router.dismissTo({ pathname: "/list/[id]", params: { id: list.id } })}
        />
        {skipped.length > 0 ? (
          <ActionButton label={t("paste.goThroughSkipped")} variant="outlined" onPress={retrySkipped} />
        ) : null}
      </StateLayout>
    </ScrollView>
  );
}

const styles = StyleSheet.create({ content: { flexGrow: 1, paddingBottom: 24 } });

import { useLocalSearchParams } from "expo-router";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { MediaDetailScreen } from "@/components/tmdb/MediaDetailScreen";
import { isMediaType } from "@cinq/tmdb";
import { t } from "@/locales/text";

export default function TitleDetailRoute() {
  const params = useLocalSearchParams<{ type: string; id: string }>();
  const id = Number(params.id);
  if (!isMediaType(params.type) || !Number.isInteger(id) || id <= 0) {
    return <EmptyScreen icon="close" title={t("details.unknownTitle")} message={t("details.unknownTitleHint")} />;
  }
  // Keyed so navigating between titles resets the screen state.
  return <MediaDetailScreen key={`${params.type}:${id}`} type={params.type} id={id} />;
}

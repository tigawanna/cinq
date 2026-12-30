import { useLocalSearchParams } from "expo-router";
import { PasteListScreen } from "@/components/watchlist/paste/PasteListScreen";

export default function PasteRoute() {
  const { listId } = useLocalSearchParams<{ listId?: string }>();
  return <PasteListScreen listId={listId} />;
}

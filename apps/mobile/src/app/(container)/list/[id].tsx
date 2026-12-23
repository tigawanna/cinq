import { useLocalSearchParams } from "expo-router";
import { ListDetailScreen } from "@/components/watchlist/ListDetailScreen";

export default function ListRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ListDetailScreen key={id} id={id} />;
}

import { useLocalSearchParams } from "expo-router";
import { SeasonScreen } from "@/components/progress/SeasonScreen";

export default function SeasonRoute() {
  const { showId, season } = useLocalSearchParams<{ showId: string; season: string }>();
  return <SeasonScreen key={`${showId}:${season}`} showId={Number(showId)} season={Number(season)} />;
}

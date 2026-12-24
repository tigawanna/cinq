import { useLocalSearchParams } from "expo-router";
import { ShowScreen } from "@/components/progress/ShowScreen";

export default function ShowRoute() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  return <ShowScreen key={id} id={Number(id)} title={title ?? ""} />;
}

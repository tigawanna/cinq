import { Redirect } from "expo-router";
import { ComparisonScreen } from "@/components/benchmark/ComparisonScreen";
import { getAppVariant } from "@/lib/react-native-firebase/config";

/** Not linked from anywhere: open `cinq://comparison`. Store builds go to the app instead. */
export default function ComparisonRoute() {
  return getAppVariant() === "production" ? <Redirect href="/" /> : <ComparisonScreen />;
}

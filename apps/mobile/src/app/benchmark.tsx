import { Redirect } from "expo-router";
import { BenchmarkScreen } from "@/components/benchmark/BenchmarkScreen";
import { getAppVariant } from "@/lib/react-native-firebase/config";

/** Not linked from anywhere: open `cinq://benchmark`. Store builds go to the app instead. */
export default function BenchmarkRoute() {
  return getAppVariant() === "production" ? <Redirect href="/" /> : <BenchmarkScreen />;
}

import { Redirect } from "expo-router";
import { SyncCheckScreen } from "@/components/benchmark/sync-check/SyncCheckScreen";
import { getAppVariant } from "@/lib/react-native-firebase/config";

/** Not linked from anywhere: open `cinq://sync-check`. Store builds go to the app instead. */
export default function SyncCheckRoute() {
  return getAppVariant() === "production" ? <Redirect href="/" /> : <SyncCheckScreen />;
}

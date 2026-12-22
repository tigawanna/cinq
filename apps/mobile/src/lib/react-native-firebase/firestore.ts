import { getFirestore } from "@react-native-firebase/firestore";
import { isFirebaseEnabled } from "./config";

/** The Firestore instance, or null when Firebase is not configured for this build. */
export function getFirestoreDb() {
  return isFirebaseEnabled() ? getFirestore() : null;
}

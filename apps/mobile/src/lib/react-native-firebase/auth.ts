import { getAuth, type User } from "@react-native-firebase/auth";
import { isFirebaseEnabled } from "./config";

export type FirebaseUser = User;

/**
 * The Firebase Auth instance, or null when Firebase is not configured for this
 * build. User-facing auth operations (sign in, sign out, tokens, the current
 * user hook) live in `@/data-access-layer/auth`.
 */
export function getFirebaseAuth() {
  return isFirebaseEnabled() ? getAuth() : null;
}

export function getCurrentUser(): FirebaseUser | null {
  return getFirebaseAuth()?.currentUser ?? null;
}

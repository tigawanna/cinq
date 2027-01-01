import { onAuthStateChanged } from "@react-native-firebase/auth";
import { hasAccounts } from "@/lib/env/client-env";
import { isFirebaseEnabled } from "@/lib/react-native-firebase/config";
import {
  getCurrentUser,
  getFirebaseAuth,
  type FirebaseUser,
} from "@/lib/react-native-firebase/auth";
import { useEffect, useState } from "react";

/**
 * Subscribes to Firebase auth state. `initializing` stays true until the first
 * callback, so screens can wait for the persisted session before deciding.
 * `available` is false in builds without Firebase or without a server that keeps accounts, which is all an
 * account is for (sign in is hidden there).
 */
export function useAuthUser() {
  const [user, setUser] = useState<FirebaseUser | null>(() => getCurrentUser());
  const [initializing, setInitializing] = useState(() => isFirebaseEnabled());

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    return onAuthStateChanged(auth, (next) => {
      setUser(next);
      setInitializing(false);
    });
  }, []);

  return { user, initializing, available: isFirebaseEnabled() && hasAccounts };
}

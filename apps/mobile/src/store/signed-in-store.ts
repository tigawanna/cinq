import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface SignedInState {
  /** Whether Cinq shows the lists of an account, or the ones of this phone. */
  isSignedIn: boolean;
  setIsSignedIn: (isSignedIn: boolean) => void;
}

let onHydrated: () => void;
/** Resolves once the saved answer is in memory. */
export const signedInReady = new Promise<void>((resolve) => {
  onHydrated = resolve;
});

/**
 * Not the same as being signed in to Firebase: that comes first, and this only once the lists of
 * the phone are in the account.
 */
export const useSignedIn = create<SignedInState>()(
  persist(
    (set) => ({
      isSignedIn: false,
      setIsSignedIn: (isSignedIn) => set({ isSignedIn }),
    }),
    {
      name: "cinq-signed-in",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ isSignedIn }) => ({ isSignedIn }),
      onRehydrateStorage: () => () => onHydrated(),
    },
  ),
);

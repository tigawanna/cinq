import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type AccountProblem =
  /** Our server couldn't be reached. Cinq tries again by itself. */
  | "offline"
  /** It answered that something is wrong there. Cinq tries again by itself. */
  | "server"
  /** Firebase no longer accepts this sign-in, for example because the account was deleted on another phone. */
  | "signedOut"
  /** The lists on this phone were synced with another account. Nothing is sent until the user chooses. */
  | "otherAccount";

/** How syncing the lists with the account goes, on this phone. Who is signed in is known by Firebase. */
interface AccountState {
  /** The account that the lists on this phone were last synced with. Null: with none, or it was deleted. */
  email: string | null;
  syncedAt: number | null;
  // Not saved: how it goes now.
  isSyncing: boolean;
  problem: AccountProblem | null;
  /** Changes that the account doesn't have yet. */
  waiting: number;
  /** Changes that it will never take. They stay on this phone. */
  refused: number;
}

const NOW = { isSyncing: false, problem: null, waiting: 0, refused: 0 };

export const useAccount = create<AccountState>()(
  persist((): AccountState => ({ email: null, syncedAt: null, ...NOW }), {
    name: "cinq-account",
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ email, syncedAt }) => ({ email, syncedAt }),
  }),
);

/** After signing out, or choosing what to do with lists of another account. */
export const clearAccountProblem = () => useAccount.setState(NOW);
/** The lists on this phone belong to nobody: a new library, or the account is gone. */
export const forgetAccount = () => useAccount.setState({ email: null, syncedAt: null, ...NOW });

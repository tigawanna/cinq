import { mutationOptions } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { clearAccountProblem, useAccount } from "@/store/account-store";
import type { LibraryDb } from "../database/database";
import { useLibraryDb } from "../provider";
import { deleteAccount, prepareAccount, signOut } from "./account-session";
import { syncWithAccount } from "./sync-lists";

/** Also without a connection: it happens on the phone. */
export const signOutMutation = () => mutationOptions({ networkMode: "always", mutationFn: signOut });
export const prepareAccountMutation = () => mutationOptions({ networkMode: "always", mutationFn: prepareAccount });
export const deleteAccountMutation = () => mutationOptions({ mutationFn: deleteAccount });

/** After the last tap, so that a few changes go together. */
const WAIT_MS = 5_000;
/** Coming back to the app asks for changes of your other phones, at most this often. */
const ASK_AGAIN_MS = 60_000;
/** After the server couldn't be reached. */
const RETRY_MS = 60_000;

/** Keeps the lists the same in the account and on this phone, while the app is open. Renders nothing. */
export function AccountSync() {
  const { user, available } = useAuthUser();
  return available && user ? <Syncing key={user.uid} email={user.email} /> : null;
}

/** Set while someone is signed in, for the button in Settings. */
let current: (() => void) | undefined;
export const syncNow = () => current?.();

function startSyncing(db: LibraryDb, email: string | null) {
  const ending = new AbortController();
  const sync = () => {
    // Waits for the user, see `OtherAccountScreen`.
    if (useAccount.getState().problem !== "otherAccount") void syncWithAccount({ db, email, signal: ending.signal });
  };
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const sendWaiting = async () => {
    clearTimeout(waiting);
    waiting = undefined;
    // What a sync brought is a change too, but there is nothing to send.
    const pending = await db.events.pendingEvents().catch(() => []);
    if (pending.length > 0 && !ending.signal.aborted) sync();
  };
  const stopListening = db.subscribe(async (changes) => {
    if (!changes.has("lists") && !changes.has("list_items")) return;
    clearTimeout(waiting);
    waiting = setTimeout(() => void sendWaiting(), WAIT_MS);
  });
  const appState = AppState.addEventListener("change", (state) => {
    if (state === "active") {
      const { syncedAt, problem } = useAccount.getState();
      if (problem !== null || (syncedAt ?? 0) < Date.now() - ASK_AGAIN_MS) sync();
    } else if (waiting !== undefined) {
      // The phone goes into a pocket right after a tap.
      void sendWaiting();
    }
  });
  const retry = setInterval(() => {
    const { problem } = useAccount.getState();
    if (AppState.currentState === "active" && (problem === "offline" || problem === "server")) sync();
  }, RETRY_MS);

  current = sync;
  sync();
  return () => {
    ending.abort();
    current = undefined;
    clearTimeout(waiting);
    clearInterval(retry);
    stopListening();
    appState.remove();
    clearAccountProblem();
  };
}

function Syncing({ email }: { email: string | null }) {
  const db = useLibraryDb();
  useEffect(() => startSyncing(db, email), [db, email]);
  return null;
}

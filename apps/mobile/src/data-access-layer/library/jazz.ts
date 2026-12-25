import type { Db } from "jazz-tools";
import { startJazzClient } from "jazz-tools/expo";
import { create } from "zustand";
import { getAccountToken } from "@/data-access-layer/auth/auth-api";
import { buildApiUrl } from "@/data-access-layer/api/client";
import { hasCinqServer } from "@/lib/env/client-env";
import { signedInReady, useSignedIn } from "@/store/signed-in-store";
import { takeOldSettings } from "./settings/old-settings";

/** What reads and writes outside React need. */
export interface LibraryDb {
  db: Db;
  /** The Jazz account of this phone, or of the person who is signed in. */
  account: string;
}

export type Session = ReturnType<typeof startJazzClient>;

/**
 * Jazz has two stores on a phone, and one of them is open.
 *
 * - `phone`: without an account. It has no server, so nothing leaves the phone. Jazz makes a device
 *   account for it.
 * - `account`: the lists of whoever is signed in. It syncs with the Cinq server.
 *
 * They are apart because Jazz ties a device account to its server: a phone that started without
 * one can't take that account along. Signing in adds what is on the phone to the account instead,
 * see `account/move.ts`.
 */
export const openPhoneSession = (): Session => startJazzClient({ serverUrl: null, initial: "device" });

/** Changing the server's address starts a new, empty store, which then fills from the server. */
export const openAccountSession = (): Session =>
  startJazzClient({ serverUrl: buildApiUrl("/jazz"), bearer: getAccountToken });

/** The session that is open now, null while the app is starting. `opened` counts them. */
export const useOpenSession = create<{ session: Session | null; opened: number }>(() => ({
  session: null,
  opened: 0,
}));

const show = (session: Session) => useOpenSession.setState(({ opened }) => ({ session, opened: opened + 1 }));

let starting: Promise<Session> | undefined;

/** Opens Jazz, once, for `<JazzProvider>` and for background work. */
export async function startSession(): Promise<Session> {
  starting ??= signedInReady.then(() => {
    const isSignedIn = useSignedIn.getState().isSignedIn && hasCinqServer;
    const session = isSignedIn ? openAccountSession() : openPhoneSession();
    if (!isSignedIn) {
      whenReady(session)
        .then(takeOldSettings)
        .catch((error: unknown) => console.warn("[settings] couldn't take the old ones along", error));
    }
    show(session);
    return session;
  });
  await starting;
  return useOpenSession.getState().session!;
}

/** Shows the lists of another session, now and at the next start. */
export function switchSession(session: Session, isSignedIn: boolean) {
  useSignedIn.getState().setIsSignedIn(isSignedIn);
  show(session);
}

/** Waits until a session is open. Rejects when it can't be, or when nobody is signed in to it. */
export async function whenReady(jazz: Session): Promise<LibraryDb> {
  // The app can still be in memory from a start that failed.
  if (jazz.getSnapshot().status === "error") await jazz.retry();
  return new Promise((resolve, reject) => {
    let stop: (() => void) | undefined;
    const check = () => {
      const { status, user, error } = jazz.getSnapshot();
      if (status === "ready" && user) resolve({ db: jazz.db, account: user.accountId });
      else if (status === "error" || status === "closed" || status === "signed-out") {
        reject(error ?? new Error("Jazz didn't open."));
      } else return;
      stop?.();
    };
    stop = jazz.subscribe(check);
    check();
  });
}

/** For work outside React, such as a background task. */
export const openLibrary = async (): Promise<LibraryDb> => whenReady(await startSession());

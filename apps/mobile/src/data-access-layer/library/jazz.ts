import type { Db } from "jazz-tools";
import { startJazzClient } from "jazz-tools/expo";

/** What reads and writes outside React need. */
export interface LibraryDb {
  db: Db;
  /** The Jazz account of this phone. */
  account: string;
}

type Session = ReturnType<typeof startJazzClient>;
let session: Session | undefined;

/**
 * The one Jazz session of the app, for `<JazzProvider>` and for background work. It has no server,
 * so nothing leaves this phone, and an account that Jazz makes for the device. Signing in with
 * Firebase will give it `serverUrl` and `bearer`; see "Move to Jazz" in PLAN.md.
 */
export function jazzSession(): Session {
  session ??= startJazzClient({ serverUrl: null, initial: "device" });
  return session;
}

/** For work outside React, such as a background task: waits until Jazz is open. */
export async function openLibrary(): Promise<LibraryDb> {
  const jazz = jazzSession();
  // The app can still be in memory from a start that failed.
  if (jazz.getSnapshot().status === "error") await jazz.retry();
  return new Promise((resolve, reject) => {
    const check = () => {
      const { status, user, error } = jazz.getSnapshot();
      if (status === "ready" && user) resolve({ db: jazz.db, account: user.accountId });
      else if (status === "error" || status === "closed") reject(error ?? new Error("Jazz didn't open."));
      else return;
      stop();
    };
    const stop = jazz.subscribe(check);
    check();
  });
}

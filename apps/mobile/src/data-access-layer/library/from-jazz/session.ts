import { startJazzClient } from "jazz-tools/expo";

/** The Jazz store of this phone. It has no server, so nothing leaves the phone. */
export async function openPhoneStore() {
  const session = startJazzClient({ serverUrl: null, initial: "device" });
  try {
    const account = await new Promise<string>((resolve, reject) => {
      let stop: (() => void) | undefined;
      const check = () => {
        const { status, user, error } = session.getSnapshot();
        if (status === "ready" && user) resolve(user.accountId);
        else if (status === "error" || status === "closed" || status === "signed-out") {
          reject(error ?? new Error("Jazz didn't open."));
        } else return;
        stop?.();
      };
      stop = session.subscribe(check);
      check();
    });
    return { db: session.db, account, close: () => session.close() };
  } catch (error) {
    await session.close();
    throw error;
  }
}

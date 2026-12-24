import { useEffect, useMemo, useRef, useState } from "react";
import { useSharedListsSession } from "@/data-access-layer/event-sourced-sqlite/shared-lists/provider";
import { createSharedList, readSharedTitles } from "@/data-access-layer/event-sourced-sqlite/shared-lists/rows";
import type { CheckApi } from "./check-api";
import { check, titles } from "./checks";

/**
 * Signs a test account in and out of the app's own provider hook. A list made while
 * the first sync runs must be on the server when `syncNow` resolves, because
 * inviting someone comes right after it.
 */
export function SessionCheck({ uid, api, onDone }: { uid: string; api: CheckApi; onDone: (error: Error | null) => void }) {
  const [isSignedIn, setIsSignedIn] = useState(true);
  const session = useMemo(() => (isSignedIn ? { uid, api } : null), [isSignedIn, uid, api]);
  const { lists, syncNow } = useSharedListsSession(session);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (lists && !wasOpen.current) {
      wasOpen.current = true;
      const run = async () => {
        const id = await createSharedList(lists, { name: "Right away", titles: titles(20) });
        await syncNow();
        await api.post(`/v1/lists/${id}/invites`, undefined, {});
        check(readSharedTitles(lists, id).length === 20, "the new list lost titles");
        setIsSignedIn(false);
      };
      run().catch(onDone);
    }
    if (!lists && wasOpen.current && !isSignedIn) onDone(null);
  }, [lists, syncNow, api, isSignedIn, onDone]);

  return null;
}

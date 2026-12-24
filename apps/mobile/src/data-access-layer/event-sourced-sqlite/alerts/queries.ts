import type { MediaType } from "@cinq/tmdb";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AppState, Linking } from "react-native";
import { useAlerts } from "@/store/alerts-store";
import { hasCinqServer } from "@/lib/env/client-env";
import { useAuthUser } from "../../auth/use-auth-user";
import { useDataSource } from "@/store/data-source-store";
import { CATALOGUE_TABLES } from "../progress/catalogue-rows";
import { setTitleMutedMutation, useIsMuted } from "../progress/queries";
import { useListsDb } from "../provider";
import { setBackgroundRefresh } from "./background-refresh";
import { areNotificationsAllowed } from "./notifications";
import { turnOffAlerts, turnOnAlerts, updateAlerts } from "./release-alerts";

const TABLES = ["watchlist_items", "watched_episodes", "watched_movies", "muted_titles", ...CATALOGUE_TABLES];
/** A refresh stores many titles in a row; one planning at the end is enough. */
const SETTLE_MS = 1500;

/** Keeps the planned alerts in line with everything they depend on, and checks for dates in the background. */
export function useReleaseAlerts() {
  const db = useListsDb();
  const isOn = useAlerts((s) => s.isOn) === true;
  const { user, initializing } = useAuthUser();
  const isSyncing = hasCinqServer && user !== null;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        updateAlerts(db).catch((error: unknown) => console.warn("[alerts] couldn't plan alerts", error));
      }, SETTLE_MS);
    };
    update();
    const stops = [
      db.live(TABLES, () => null).subscribe(update),
      useDataSource.subscribe((now, before) => {
        if (now.region !== before.region) update();
      }),
    ];
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") update();
    });
    return () => {
      clearTimeout(timer);
      for (const stop of stops) stop();
      appState.remove();
    };
  }, [db]);

  useEffect(() => {
    if (initializing) return;
    setBackgroundRefresh({ isOn, isSyncing }).catch((error: unknown) => {
      console.warn("[alerts] could not schedule background checks", error);
    });
  }, [isOn, isSyncing, initializing]);
}

/** The switch for all alerts. `isBlocked`: wanted, but the phone's settings don't allow it. */
export function useAlertsSwitch() {
  const db = useListsDb();
  const isWanted = useAlerts((s) => s.isOn);
  const [isAllowed, setIsAllowed] = useState(true);
  const change = useMutation({
    networkMode: "always",
    mutationFn: async (isOn: boolean) => {
      if (isOn) setIsAllowed(await turnOnAlerts(db));
      else await turnOffAlerts(db);
    },
  });

  useEffect(() => {
    if (!isWanted) return;
    // They can be switched off in the phone's settings, and on again.
    const check = () => void areNotificationsAllowed().then(setIsAllowed, () => undefined);
    check();
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => appState.remove();
  }, [isWanted]);

  return {
    isAnswered: isWanted !== null,
    isOn: isWanted === true && isAllowed,
    isBlocked: isWanted === true && !isAllowed,
    isPending: change.isPending,
    setIsOn: change.mutate,
  };
}

/** The bell on a title's page. Turns alerts on in general too, if they were off. */
export function useTitleAlerts(type: MediaType, id: number) {
  const db = useListsDb();
  const isMuted = useIsMuted(type, id);
  const { isOn: areOn, isBlocked, setIsOn } = useAlertsSwitch();
  const { mutate: setMuted } = useMutation(setTitleMutedMutation(db));
  const isOn = areOn && !isMuted;
  const toggle = () => {
    if (isOn) {
      setMuted({ type, id, muted: true });
      return;
    }
    if (isMuted) setMuted({ type, id, muted: false });
    if (isBlocked) void Linking.openSettings();
    else if (!areOn) setIsOn(true);
  };
  return { isOn, toggle };
}

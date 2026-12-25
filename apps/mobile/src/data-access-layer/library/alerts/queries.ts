import type { MediaType } from "@cinq/tmdb";
import { useDebouncedCallback } from "@tanstack/react-pacer/debouncer";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AppState, Linking } from "react-native";
import { useAlerts } from "@/store/alerts-store";
import { useDataSource } from "@/store/data-source-store";
import { setTitleMutedMutation, useIsMuted } from "../progress/queries";
import { useLibrary, useLibraryDb } from "../provider";
import { setBackgroundRefresh } from "./background-refresh";
import { areNotificationsAllowed } from "./notifications";
import { turnOffAlerts, turnOnAlerts, updateAlerts } from "./release-alerts";

/** A refresh stores many titles in a row; one planning at the end is enough. */
const SETTLE_MS = 1500;

/** Keeps the planned alerts in line with everything they depend on, and checks for dates in the background. */
export function useReleaseAlerts() {
  const db = useLibraryDb();
  const library = useLibrary();
  const isOn = useAlerts((s) => s.isOn) === true;
  const region = useDataSource((s) => s.region);
  const update = useDebouncedCallback(
    () => void updateAlerts(db).catch((error: unknown) => console.warn("[alerts] couldn't plan alerts", error)),
    { wait: SETTLE_MS },
  );

  useEffect(() => update(), [update, library, region]);
  useEffect(() => {
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") update();
    });
    return () => appState.remove();
  }, [update]);

  useEffect(() => {
    setBackgroundRefresh(isOn).catch((error: unknown) => {
      console.warn("[alerts] could not schedule background checks", error);
    });
  }, [isOn]);
}

/** The switch for all alerts. `isBlocked`: wanted, but the phone's settings don't allow it. */
export function useAlertsSwitch() {
  const db = useLibraryDb();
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
  const db = useLibraryDb();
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

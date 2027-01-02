import { useMutation } from "@tanstack/react-query";
import { useLibraryDb, useSettings } from "../provider";
import { onDevice } from "../watchlist-queries";
import { changeSettings, phoneRegion, type Settings } from "./settings-rows";

export function useChangeSettings() {
  const db = useLibraryDb();
  return useMutation({ ...onDevice, mutationFn: (change: Partial<Settings>) => changeSettings({ db, change }) }).mutate;
}

/** Whose release dates to show. */
export const useRegion = () => useSettings().region ?? phoneRegion();

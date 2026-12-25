import { useMutation } from "@tanstack/react-query";
import { useOwnSettings } from "@/store/own-settings-store";
import { useLibraryDb, useSettings } from "../provider";
import { onDevice } from "../watchlist-queries";
import { changeSettings, keepOwnSettings, phoneRegion, shareSettings, type Settings } from "./settings-rows";

export function useChangeSettings() {
  const db = useLibraryDb();
  return useMutation({ ...onDevice, mutationFn: (change: Partial<Settings>) => changeSettings({ db, change }) }).mutate;
}

/** Whether this phone uses the same settings as your other phones. */
export function useSharedSettingsSwitch() {
  const db = useLibraryDb();
  const isShared = useOwnSettings((s) => s.phone === null);
  const change = useMutation({
    ...onDevice,
    mutationFn: (shared: boolean) =>
      shared ? shareSettings({ db }) : keepOwnSettings({ db, phone: crypto.randomUUID() }),
  });
  return { isShared, isPending: change.isPending, setIsShared: change.mutate };
}

/** Whose release dates to show. */
export const useRegion = () => useSettings().region ?? phoneRegion();

import { mutationOptions } from "@tanstack/react-query";
import type { LibraryDb } from "../jazz";
import { onDevice } from "../watchlist-queries";
import { mergeLibrary } from "../watchlist-rows";
import { pickTraktExport, type TraktPlan } from "./import";

export function pickTraktExportMutation(db: LibraryDb) {
  return mutationOptions({ networkMode: "always", mutationFn: () => pickTraktExport(db) });
}

export function importTraktMutation(db: LibraryDb, onProgress: (done: number) => void) {
  return mutationOptions({
    ...onDevice,
    mutationFn: ({ data }: TraktPlan) => mergeLibrary({ db, incoming: data, onProgress }),
  });
}

import { mutationOptions } from "@tanstack/react-query";
import type { LibraryDb } from "../jazz";
import { onDevice } from "../watchlist-queries";
import { pickTraktExport, runImport, type TraktPlan } from "./import";

export function pickTraktExportMutation(db: LibraryDb) {
  return mutationOptions({ networkMode: "always", mutationFn: () => pickTraktExport(db) });
}

export function importTraktMutation(db: LibraryDb, onProgress: (done: number) => void) {
  return mutationOptions({ ...onDevice, mutationFn: (plan: TraktPlan) => runImport(db, plan, onProgress) });
}

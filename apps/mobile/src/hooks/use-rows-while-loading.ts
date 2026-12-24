import { useState } from "react";

const NONE: never[] = [];

/** TanStack DB has no `keepPreviousData` yet: the last loaded rows, for while other ones load. */
export function useRowsWhileLoading<Row>(rows: Row[], isLoading: boolean): { rows: Row[]; arePrevious: boolean } {
  const [loaded, setLoaded] = useState<Row[]>(NONE);
  if (!isLoading && loaded !== rows) setLoaded(rows);
  const arePrevious = isLoading && rows.length === 0 && loaded.length > 0;
  return { rows: arePrevious ? loaded : rows, arePrevious };
}

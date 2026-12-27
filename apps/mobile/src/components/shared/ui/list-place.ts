/** Until a new list has scrolled to its place, it reports the rows at the top. */
const SETTLE_TIME = 500;

/**
 * Remembers which item is at the top of a list, for when another window size needs a new list.
 * A place only counts for the `key` it was reported with; other rows start at the top.
 */
export function createListPlace() {
  let place = { key: "", index: 0 };
  let settledAt = 0;
  return {
    /** The item a new list has to start at. Call it once per list. */
    start(key: string, count: number, now = Date.now()) {
      settledAt = now + SETTLE_TIME;
      if (place.key !== key) place = { key, index: 0 };
      return Math.max(0, Math.min(place.index, count - 1));
    },
    /** `index` is the first item in view. */
    report(key: string, index: number, columns: number, now = Date.now()) {
      if (place.key !== key) return;
      if (index < place.index && now < settledAt) return;
      // Still in the first row: keep it, or folding and unfolding would creep towards the top.
      if (index <= place.index && place.index < index + columns) return;
      place = { key, index };
    },
  };
}

export type ListPlace = ReturnType<typeof createListPlace>;

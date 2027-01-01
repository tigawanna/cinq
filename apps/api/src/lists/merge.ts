/**
 * What happens when phones change the same row without knowing of each other. Pure: no database here.
 *
 * - Each field keeps the time of its last edit, and the newest edit wins. So two phones can change different
 *   things of one list, whichever of them reaches us first.
 * - Being there is a field too: the newest of adding and removing wins. An edit never brings a row back:
 *   ticking a movie on one phone must not undo taking it out of the list on another.
 * - Sending an edit twice changes nothing.
 */
import type { JsonRow } from "./rows";

export interface Stored {
  row: JsonRow;
  /** When each unit of fields was last changed, by its first field. `EXISTS`: added or removed. */
  edited: Record<string, number>;
  isDeleted: boolean;
}

export interface Edit {
  type: "insert" | "update" | "delete";
  /** The whole row as the phone has it. Empty for a delete. */
  payload: JsonRow;
  /** The row before the edit, which shows what the edit changed. */
  previous: JsonRow | null;
  /** On the clock of the phone, but never later than now. */
  time: number;
  /** The phone had our newest version, so this is an answer to it and not a conflict, whatever its clock says. */
  knowsNewest: boolean;
}

/** Fields that only make sense together change together. */
export type Units = readonly (readonly string[])[];

const EXISTS = "exists";

export interface Merged {
  stored: Stored;
  hasChanged: boolean;
  /** Whether the phone that sent this already shows the row as it is now. */
  isOnPhone: boolean;
}

const differs = (unit: readonly string[], a: JsonRow, b: JsonRow) =>
  unit.some((field) => (a[field] ?? null) !== (b[field] ?? null));

export function merge(
  stored: Stored | undefined,
  { type, payload, previous, time, knowsNewest }: Edit,
  {
    units,
    oldest,
  }: {
    units: Units;
    /** Of two times the earliest stays, such as when it was added. */ oldest: string;
  },
): Merged | null {
  if (type === "delete") {
    // Never here: it was added and removed before we heard of it.
    if (!stored) return null;
    const isNewer = knowsNewest || time >= stored.edited[EXISTS]!;
    if (stored.isDeleted || !isNewer)
      return { stored, hasChanged: false, isOnPhone: stored.isDeleted };
    const edited = { ...stored.edited, [EXISTS]: Math.max(time, stored.edited[EXISTS]!) };
    return { stored: { ...stored, edited, isDeleted: true }, hasChanged: true, isOnPhone: true };
  }

  const isAdding = type === "insert" || !stored;
  const isBack = stored?.isDeleted && isAdding && (knowsNewest || time >= stored.edited[EXISTS]!);
  if (!stored || isBack) {
    const edited = Object.fromEntries(
      [EXISTS, ...units.map((unit) => unit[0]!)].map((name) => [name, time]),
    );
    return {
      stored: { row: payload, edited, isDeleted: false },
      hasChanged: true,
      isOnPhone: true,
    };
  }
  if (stored.isDeleted) return { stored, hasChanged: false, isOnPhone: false };

  const row = { ...stored.row };
  const edited = { ...stored.edited };
  let hasChanged = false;
  for (const unit of units) {
    const name = unit[0]!;
    // Added on two phones: what one of them chose stays, and what nobody chose says nothing.
    const isMeant = isAdding
      ? unit.some(
          (field) =>
            payload[field] !== null && payload[field] !== false && payload[field] !== "private",
        )
      : !previous || differs(unit, payload, previous);
    if (!isMeant || !(knowsNewest || time >= edited[name]!)) continue;
    edited[name] = Math.max(time, edited[name]!);
    if (!differs(unit, payload, row)) continue;
    for (const field of unit) row[field] = payload[field] ?? null;
    hasChanged = true;
  }
  if ((payload[oldest] as number) < (row[oldest] as number)) {
    row[oldest] = payload[oldest];
    hasChanged = true;
  }
  if (isAdding && time > edited[EXISTS]!) {
    edited[EXISTS] = time;
    hasChanged = true;
  }
  return {
    stored: { row, edited, isDeleted: false },
    hasChanged,
    isOnPhone: !differs(Object.keys(payload), payload, row),
  };
}

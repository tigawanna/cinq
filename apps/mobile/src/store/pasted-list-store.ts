import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { toText, type PastedLine } from "@/components/watchlist/paste/pasted-lines";

interface PastedList {
  /** The list its titles go to. */
  listId: string;
  /** Empty when nothing was pasted. */
  lines: PastedLine[];
  /** The line you are at. After the last one, all are done. */
  index: number;
  /** Text to start the form with. */
  draft: string;
}

interface PastedListState extends PastedList {
  /** Not saved: the last move was to an earlier line. */
  movedBack: boolean;
  start: (listId: string, lines: PastedLine[]) => void;
  /** Goes to the next line. Skipping a line that was added before leaves it added. */
  settle: (outcome: "added" | "skipped") => void;
  goBack: () => void;
  /** Goes back to a line as if nothing was chosen for it. */
  reopen: (index: number) => void;
  /** Starts with the skipped lines again. */
  retrySkipped: () => void;
  /** Back to the form, with the lines that weren't added. */
  editRest: () => void;
  /** Does nothing while there are lines left. */
  forgetIfDone: () => void;
}

const NOTHING: PastedList = { listId: "", lines: [], index: 0, draft: "" };

const replaceAt = (lines: PastedLine[], index: number, outcome: PastedLine["outcome"]) =>
  lines.map((line, at) => (at === index ? { ...line, outcome } : line));

/** The pasted list you are going through. Saved, because a long one takes more than one sitting. */
export const usePastedList = create<PastedListState>()(
  persist(
    (set) => ({
      ...NOTHING,
      movedBack: false,
      start: (listId, lines) => set({ ...NOTHING, listId, lines, movedBack: false }),
      settle: (outcome) =>
        set(({ lines, index }) => ({
          lines: replaceAt(lines, index, lines[index]?.outcome === "added" ? "added" : outcome),
          index: Math.min(index + 1, lines.length),
          movedBack: false,
        })),
      goBack: () => set(({ index }) => ({ index: Math.max(0, index - 1), movedBack: true })),
      reopen: (index) => set(({ lines }) => ({ lines: replaceAt(lines, index, null), index, movedBack: true })),
      retrySkipped: () =>
        set(({ lines }) => {
          const added = lines.filter((line) => line.outcome === "added");
          const rest = lines.filter((line) => line.outcome !== "added");
          return {
            lines: [...added, ...rest.map((line) => ({ ...line, outcome: null }))],
            index: added.length,
            movedBack: false,
          };
        }),
      editRest: () =>
        set(({ listId, lines }) => ({
          ...NOTHING,
          listId,
          draft: toText(lines.filter((line) => line.outcome !== "added")),
        })),
      forgetIfDone: () => set(({ lines, index }) => (index >= lines.length && lines.length > 0 ? NOTHING : {})),
    }),
    {
      name: "cinq-pasted-list",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ listId, lines, index, draft }) => ({ listId, lines, index, draft }),
    },
  ),
);

/** How many lines are left, 0 when there is no pasted list. */
export const useLinesLeft = () => usePastedList((s) => s.lines.length - s.index);

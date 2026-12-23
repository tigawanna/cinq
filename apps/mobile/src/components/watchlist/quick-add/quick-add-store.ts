import { create } from "zustand";
import type { Rect } from "@/components/shared/transitions/poster-flight";
import type { MediaLike } from "@/types/unified-media";

interface QuickAddState {
  /** The title being added, and the button the popover points at. */
  picking: { media: MediaLike; anchor: Rect } | null;
  /** Naming a new list that starts with this title. */
  naming: MediaLike | null;
  pickLists: (media: MediaLike, anchor: Rect) => void;
  nameNewList: (media: MediaLike) => void;
  close: () => void;
}

/** Any bookmark can open the one quick-add popover, drawn above the navigator by `<QuickAdd>`. */
export const useQuickAdd = create<QuickAddState>()((set) => ({
  picking: null,
  naming: null,
  pickLists: (media, anchor) => set({ picking: { media, anchor }, naming: null }),
  nameNewList: (media) => set({ picking: null, naming: media }),
  close: () => set({ picking: null, naming: null }),
}));

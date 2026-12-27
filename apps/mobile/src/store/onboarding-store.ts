import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export const ONBOARDING_STEPS = ["welcome", "tmdb", "trakt", "alerts"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

interface OnboardingState {
  /** Where someone is in the introduction. Saved, because fetching a key means leaving the app. */
  step: OnboardingStep;
  isDone: boolean;
  /** False until the saved state has been read from storage. */
  ready: boolean;
  goTo: (step: OnboardingStep) => void;
  finish: () => void;
}

export const useOnboarding = create<OnboardingState>()(
  persist(
    (set) => ({
      step: "welcome",
      isDone: false,
      ready: false,
      goTo: (step) => set({ step }),
      finish: () => set({ isDone: true }),
    }),
    {
      name: "cinq-onboarding",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ step, isDone }) => ({ step, isDone }),
      // Runs on failure too, so a broken store can't keep the app closed.
      onRehydrateStorage: () => () => useOnboarding.setState({ ready: true }),
    },
  ),
);

/** Who has a key or saved titles used Cinq before it had an introduction, and doesn't need one. */
export function needsOnboarding({
  isDone,
  step,
  hasAccess,
  hasTitles,
}: {
  isDone: boolean;
  step: OnboardingStep;
  hasAccess: boolean;
  hasTitles: boolean;
}): boolean {
  if (isDone) return false;
  // Halfway: a key or an import from an earlier step is no reason to stop.
  if (step !== "welcome") return true;
  return !hasAccess && !hasTitles;
}

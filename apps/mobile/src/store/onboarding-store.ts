import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { hasCinqServer } from "@/lib/env/client-env";

/** What Cinq does. Can be skipped in one go. */
export const FEATURE_STEPS = ["welcome", "list", "discover", "progress", "calendar", "yours"] as const;
const ALL_SETUP_STEPS = ["tmdb", "trakt", "alerts"] as const;
export type OnboardingStep = (typeof FEATURE_STEPS | typeof ALL_SETUP_STEPS)[number];
/** What is worth setting up. With a Cinq server nobody needs a key of their own. */
export const SETUP_STEPS = ALL_SETUP_STEPS.filter((step) => step !== "tmdb" || !hasCinqServer);
export const ONBOARDING_STEPS: readonly OnboardingStep[] = [...FEATURE_STEPS, ...SETUP_STEPS];
/**
 * Everything there is a screen for. "sharing" is ready but not in the steps, so nobody sees it: add it to
 * `FEATURE_STEPS` once lists can be shared (phase 5 in PLAN.md).
 */
export type OnboardingScreenName = OnboardingStep | "sharing";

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
      // Stopped at a step that this version doesn't have.
      merge: (saved, current) => {
        const merged = { ...current, ...(saved as Partial<OnboardingState> | undefined) };
        if (!ONBOARDING_STEPS.includes(merged.step)) merged.step = SETUP_STEPS[0]!;
        return merged;
      },
      // Runs on failure too, so a broken store can't keep the app closed.
      onRehydrateStorage: () => () => useOnboarding.setState({ ready: true }),
    },
  ),
);

/** Who has a key or saved titles used Cinq before it had an introduction, and doesn't need one. */
export function needsOnboarding({
  isDone,
  step,
  hasKey,
  hasTitles,
}: {
  isDone: boolean;
  step: OnboardingStep;
  /** Of their own. Movies from our server say nothing about somebody. */
  hasKey: boolean;
  hasTitles: boolean;
}): boolean {
  if (isDone) return false;
  // Halfway: a key or an import from an earlier step is no reason to stop.
  if (step !== "welcome") return true;
  return !hasKey && !hasTitles;
}

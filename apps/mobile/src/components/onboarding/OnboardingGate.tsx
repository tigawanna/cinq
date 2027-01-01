import { useEffect, type ReactNode } from "react";
import { SafeSides } from "@/components/shared/ui/SafeSides";
import { useLibrary } from "@/data-access-layer/library/provider";
import { useDataSource } from "@/store/data-source-store";
import { needsOnboarding, useOnboarding } from "@/store/onboarding-store";
import { OnboardingScreen } from "./OnboardingScreen";

/** The introduction for somebody new, and the app for everybody else. */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const { ready, isDone, step, finish } = useOnboarding();
  const isSourceReady = useDataSource((s) => s.ready);
  const hasKey = useDataSource((s) => s.tmdbKey !== null);
  const { items, watchedEpisodes, watchedMovies } = useLibrary();
  const hasTitles = items.length + watchedEpisodes.size + watchedMovies.size > 0;
  const isKnown = ready && isSourceReady;
  const isNeeded = isKnown && needsOnboarding({ isDone, step, hasKey, hasTitles });

  useEffect(() => {
    // So that removing the key later doesn't bring it up.
    if (isKnown && !isNeeded && !isDone) finish();
  }, [isKnown, isNeeded, isDone, finish]);

  if (!isKnown) return null;
  if (!isNeeded) return children;
  return (
    <SafeSides>
      <OnboardingScreen />
    </SafeSides>
  );
}

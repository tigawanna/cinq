import { useEffect, type ReactNode } from "react";
import { SafeSides } from "@/components/shared/ui/SafeSides";
import { useLibrary } from "@/data-access-layer/library/provider";
import { useCatalogueAccess } from "@/store/data-source-store";
import { needsOnboarding, useOnboarding } from "@/store/onboarding-store";
import { OnboardingScreen } from "./OnboardingScreen";

/** The introduction for somebody new, and the app for everybody else. */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const { ready, isDone, step, finish } = useOnboarding();
  const access = useCatalogueAccess();
  const hasTitles = useLibrary().items.length > 0;
  const isKnown = ready && access !== "loading";
  const isNeeded = isKnown && needsOnboarding({ isDone, step, hasAccess: access === "ready", hasTitles });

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

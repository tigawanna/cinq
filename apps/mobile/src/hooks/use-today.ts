import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { addDays, atHour, localToday } from "@/lib/calendar-date";

/** Tells when the date on this phone may have changed: at midnight, and on coming back to the app. */
function subscribe(onChange: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const waitForMidnight = () => {
    clearTimeout(timer);
    const midnight = atHour(addDays(localToday(), 1), 0).getTime();
    timer = setTimeout(check, midnight - Date.now() + 1000);
  };
  const check = () => {
    onChange();
    waitForMidnight();
  };
  waitForMidnight();
  // Timers stand still while the phone sleeps.
  const appState = AppState.addEventListener("change", (state) => {
    if (state === "active") check();
  });
  return () => {
    clearTimeout(timer);
    appState.remove();
  };
}

/** Today's date on this phone, YYYY-MM-DD. */
export const useToday = () => useSyncExternalStore(subscribe, () => localToday());

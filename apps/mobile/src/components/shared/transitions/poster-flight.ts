import { Easing, makeMutable, withDelay, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { HostInstance } from "react-native";
import { create } from "zustand";

/**
 * The poster that flies from a card into the detail screen, and back.
 *
 * Reanimated's own shared element transitions are still behind a native build
 * flag, so this draws a copy of the poster above the navigator (see
 * PosterFlights.tsx) and moves that, while the card and the detail screen hide
 * theirs. One flight lives as long as its detail screen is open, so the way back
 * starts with an image that is already loaded.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Flight {
  id: string;
  /** `${media_type}:${id}` */
  titleKey: string;
  cardId: string;
  uri: string;
  measureCard: () => Rect | null;
  /** Size the copy is drawn at; it is only ever scaled from here. */
  base: { width: number; height: number };
  card: SharedValue<Rect>;
  slot: SharedValue<Rect>;
  /** 0 on the card, 1 in the detail screen. */
  progress: SharedValue<number>;
  copyOpacity: SharedValue<number>;
  slotOpacity: SharedValue<number>;
  /** The copy's image is on screen. */
  displayed: boolean;
  /** The detail screen has said where its poster goes. */
  slotKnown: boolean;
  phase: "opening" | "landed" | "closing";
}

interface FlightState {
  flights: Flight[];
  /** Cards whose own poster is hidden because its copy is away. */
  hiddenCards: string[];
}

export const usePosterFlights = create<FlightState>()(() => ({ flights: [], hiddenCards: [] }));

const OPEN = { duration: 480, easing: Easing.bezier(0.2, 0, 0, 1) };
/** The detail screen stays mounted, invisible, for this long after it is told to leave. */
export const RETURN_DURATION = 380;
const CLOSE = { duration: RETURN_DURATION, easing: Easing.bezier(0.2, 0, 0, 1) };
/** Long enough for the poster underneath to be drawn before its copy goes. */
const HANDOVER = 80;
/** How long the detail screen may take to appear before the flight is called off. */
const SLOT_TIMEOUT = 2500;

/** Where a view is in the window, or null if it is gone. */
export function measureView(view: HostInstance | null): Rect | null {
  const rect = view?.getBoundingClientRect();
  if (!rect || rect.width === 0) return null;
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

const find = (id: string) => usePosterFlights.getState().flights.find((flight) => flight.id === id);

function patch(id: string, change: Partial<Flight>) {
  usePosterFlights.setState((s) => ({
    flights: s.flights.map((flight) => (flight.id === id ? { ...flight, ...change } : flight)),
  }));
}

function showCard(cardId: string) {
  usePosterFlights.setState((s) => ({ hiddenCards: s.hiddenCards.filter((other) => other !== cardId) }));
}

function remove(id: string) {
  const flight = find(id);
  if (!flight) return;
  showCard(flight.cardId);
  usePosterFlights.setState((s) => ({ flights: s.flights.filter((other) => other.id !== id) }));
}

let lastId = 0;

/** Call right before navigating to the detail screen. */
export function launchPoster(options: {
  titleKey: string;
  cardId: string;
  uri: string;
  measureCard: () => Rect | null;
}) {
  const card = options.measureCard();
  if (!card) return;
  const id = String(++lastId);
  // Never drawn smaller than the detail screen's poster, or it would arrive blurry.
  const width = Math.max(card.width, 116);
  const flight: Flight = {
    ...options,
    id,
    base: { width, height: (width * card.height) / card.width },
    card: makeMutable(card),
    slot: makeMutable(card),
    progress: makeMutable(0),
    copyOpacity: makeMutable(1),
    slotOpacity: makeMutable(0),
    displayed: false,
    slotKnown: false,
    phase: "opening",
  };
  usePosterFlights.setState((s) => ({ flights: [...s.flights, flight] }));
  setTimeout(() => {
    if (find(id)?.slotKnown === false) remove(id);
  }, SLOT_TIMEOUT);
}

/** The flight on its way to this title, for the detail screen that just mounted. */
export function findIncomingFlight(titleKey: string): Flight | undefined {
  return usePosterFlights
    .getState()
    .flights.findLast((flight) => flight.titleKey === titleKey && flight.phase === "opening" && !flight.slotKnown);
}

function takeOff(id: string) {
  const flight = find(id);
  if (!flight?.displayed || !flight.slotKnown || flight.phase !== "opening") return;
  flight.progress.set(
    withTiming(1, OPEN, (finished) => {
      "worklet";
      if (finished) scheduleOnRN(land, id);
    }),
  );
}

function land(id: string) {
  const flight = find(id);
  if (flight?.phase !== "opening") return;
  flight.slotOpacity.set(1);
  flight.copyOpacity.set(withDelay(HANDOVER, withTiming(0, { duration: 1 })));
  patch(id, { phase: "landed" });
}

/** The copy covers the card now, so the card's own poster can go. */
export function onCopyDisplayed(id: string) {
  const flight = find(id);
  if (!flight || flight.displayed) return;
  usePosterFlights.setState((s) => ({ hiddenCards: [...s.hiddenCards, flight.cardId] }));
  patch(id, { displayed: true });
  takeOff(id);
}

export function onSlotMeasured(id: string, slot: Rect) {
  const flight = find(id);
  if (!flight || flight.slotKnown) return;
  flight.slot.set(slot);
  patch(id, { slotKnown: true });
  takeOff(id);
}

/**
 * Call as the detail screen leaves. `slot` is null when its poster is scrolled
 * out of view. Returns whether the poster is flying back.
 */
export function returnPoster(id: string, slot: Rect | null): boolean {
  const flight = find(id);
  if (!flight || flight.phase === "closing") return false;
  // Measured again: the list may have changed, or the card may be gone from it.
  const card = flight.measureCard();
  if (!slot || !card || !flight.displayed) {
    remove(id);
    return false;
  }
  flight.card.set(card);
  flight.slot.set(slot);
  flight.copyOpacity.set(1);
  flight.slotOpacity.set(0);
  patch(id, { phase: "closing" });
  flight.progress.set(
    withTiming(0, CLOSE, () => {
      "worklet";
      scheduleOnRN(finishReturn, id);
    }),
  );
  return true;
}

function finishReturn(id: string) {
  const flight = find(id);
  if (!flight) return;
  showCard(flight.cardId);
  setTimeout(() => remove(id), HANDOVER);
}

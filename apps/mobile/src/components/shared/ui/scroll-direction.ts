/** Less than this is a finger that isn't quite still. */
const TRAVEL = 24;

interface ScrollPosition {
  offset: number;
  /** Height of the list on screen, and of everything in it. */
  window: number;
  content: number;
  /** Space at the end of the list that is only there for the tab bar. */
  room: number;
}

/** Tells which way a list is going, once it has clearly gone that way. */
export function createScrollDirection() {
  let turnedAt = 0;
  let last = 0;
  let lastWindow = 0;
  return ({ offset, window, content, room }: ScrollPosition): "further" | "back" | null => {
    const end = content - window;
    // Pulled past the start or the end, it springs back by itself.
    const at = Math.max(0, Math.min(offset, end));
    // Turning or unfolding the phone moves the list too.
    if (window !== lastWindow) {
      lastWindow = window;
      turnedAt = last = at;
      return null;
    }
    const isTurn = Math.sign(at - last) * Math.sign(last - turnedAt) < 0;
    if (isTurn) turnedAt = last;
    last = at;
    if (at < TRAVEL) return "back";
    if (at - turnedAt >= TRAVEL) return end > room ? "further" : null;
    return turnedAt - at >= TRAVEL ? "back" : null;
  };
}

/**
 * When phones talk to the server. Every phone uses the same moments, so the
 * server and its database wake up once for all of them instead of all day long.
 *
 * Opening the app, pull-to-refresh and sharing or joining a list do not wait.
 */
const MINUTE = 60_000;

/** While the app is open: :00, :15, :30 and :45, spread over 30 seconds. */
export const SYNC_SLOTS = { everyMs: 15 * MINUTE, jitterMs: 30_000 };

/**
 * While it is closed: hourly, in the first 20 minutes. Android starts the task about
 * every 15 minutes at a moment of its own choosing; the window is what keeps the
 * phones together.
 */
export const BACKGROUND_SLOTS = { everyMs: 60 * MINUTE };
export const BACKGROUND_WINDOW_MS = 20 * MINUTE;
export const BACKGROUND_TASK_MINUTES = 15;

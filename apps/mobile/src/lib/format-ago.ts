const HOUR = 60 * 60 * 1000;

function startOfDay(time: number) {
  return new Date(time).setHours(0, 0, 0, 0);
}

/** "2h ago", "Yesterday", "3 days ago", "Last week"… and a date once it is over a month. */
export function formatAgo(time: number, now = Date.now()): string {
  const hours = Math.floor((now - time) / HOUR);
  if (hours < 1) return "Just now";
  // Rounded, because a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((startOfDay(now) - startOfDay(time)) / (24 * HOUR));
  if (days === 0) return `${hours}h ago`;
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "Last week";
  if (days < 31) return `${Math.floor(days / 7)} weeks ago`;
  return new Date(time).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

/** For inside a sentence: "yesterday", but a date keeps its capital, "Jun 21, 2022". */
export function formatAgoInline(time: number, now = Date.now()): string {
  const text = formatAgo(time, now);
  return /^(Just now|Yesterday|Last week)$/.test(text) ? text.toLowerCase() : text;
}

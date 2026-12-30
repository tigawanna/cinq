import { t } from "@/locales/text";

const HOUR = 60 * 60 * 1000;

function startOfDay(time: number) {
  return new Date(time).setHours(0, 0, 0, 0);
}

/** "2h ago", "Yesterday", "3 days ago", "Last week"… and a date once it is over a month. */
export function formatAgo(time: number, now = Date.now()): string {
  const hours = Math.floor((now - time) / HOUR);
  if (hours < 1) return t("dates.justNow");
  // Rounded, because a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((startOfDay(now) - startOfDay(time)) / (24 * HOUR));
  if (days === 0) return t("dates.hoursAgo", { hours });
  if (days === 1) return t("dates.yesterday");
  if (days < 7) return t("dates.daysAgo", { count: days });
  if (days < 14) return t("dates.lastWeek");
  if (days < 31) return t("dates.weeksAgo", { count: Math.floor(days / 7) });
  return new Date(time).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

const INLINE = new Map([
  [t("dates.justNow"), t("dates.justNowInline")],
  [t("dates.yesterday"), t("dates.yesterdayInline")],
  [t("dates.lastWeek"), t("dates.lastWeekInline")],
]);

/** For inside a sentence: "yesterday", but a date keeps its capital, "Jun 21, 2022". */
export function formatAgoInline(time: number, now = Date.now()): string {
  const text = formatAgo(time, now);
  return INLINE.get(text) ?? text;
}

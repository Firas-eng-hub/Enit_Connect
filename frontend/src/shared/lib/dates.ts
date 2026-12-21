import { displayLocale } from './utils';

export const DAY_MS = 24 * 60 * 60 * 1000;

type DateInput = string | number | Date;

const format = (date: DateInput, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleString(displayLocale(), options);

/** "12 Jan" */
export const formatShortDay = (date: DateInput) => format(date, { day: 'numeric', month: 'short' });

/** "Tuesday 12 January" */
export const formatLongDay = (date: DateInput) =>
  format(date, { weekday: 'long', day: 'numeric', month: 'long' });

/** "Tue 12 Jan" */
export const formatWeekday = (date: DateInput) =>
  format(date, { weekday: 'short', day: 'numeric', month: 'short' });

/** "10:00" */
export const formatTime = (date: DateInput) => format(date, { hour: '2-digit', minute: '2-digit' });

/** Whole calendar days from `from` to `to` in the viewer's time zone. */
export function daysBetween(from: DateInput, to: DateInput): number {
  const a = new Date(from);
  const b = new Date(to);
  const start = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const end = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((end - start) / DAY_MS);
}

/** "today", "yesterday", "12 days ago", "in 3 days" */
export function formatRelativeDay(date: DateInput, now: DateInput = Date.now()): string {
  const days = daysBetween(now, date);
  const formatter = new Intl.RelativeTimeFormat(displayLocale(), { numeric: 'auto' });
  if (Math.abs(days) >= 60) return formatter.format(Math.round(days / 30), 'month');
  return formatter.format(days, 'day');
}

/** The viewer's time zone, for "times are shown in …" notes. */
export const viewerTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ');

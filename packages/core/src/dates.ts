// Display dates, the same on web and mobile: "19 Dec" / "19 Dec 2026" (unambiguous in every locale),
// relative time for feeds. Pure; `now` is injectable. No Intl, so Hermes and every browser agree.
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// "YYYY-MM-DD" is a calendar date (no timezone, so it never shifts a day); anything longer is an instant.
const toDate = (s: string) => (s.length === 10 ? new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) : new Date(s));
const bad = (d: Date) => Number.isNaN(d.getTime());
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysBetween = (a: Date, b: Date) => Math.round((dayStart(b) - dayStart(a)) / 86_400_000);

/** "19 Dec", with the year when it isn't this year. */
export function shortDate(s: string, now = new Date()): string {
  const d = toDate(s);
  if (bad(d)) return "";
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

/** "19 Dec 2026". */
export function longDate(s: string): string {
  const d = toDate(s);
  return bad(d) ? "" : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "2026-12" or "2026-12-01" → "December 2026". */
export function monthLabel(s: string): string {
  return `${MONTHS_LONG[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`;
}

export function relativeTime(iso: string, now = new Date()): string {
  const d = toDate(iso);
  if (bad(d)) return "";
  const mins = Math.floor((now.getTime() - d.getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const days = daysBetween(d, now);
  if (days === 0) return `${Math.floor(mins / 60)}h ago`;
  if (days === 1) return "Yesterday";
  return days < 7 ? `${days}d ago` : shortDate(iso, now);
}

export function dayLabel(iso: string, now = new Date()): string {
  const days = daysBetween(toDate(iso), now);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : shortDate(iso, now);
}

export function groupByDay<T extends { createdAt: string }>(rows: T[], now = new Date()): { title: string; data: T[] }[] {
  const out: { title: string; data: T[] }[] = [];
  for (const r of rows) {
    const title = dayLabel(r.createdAt, now);
    if (out.at(-1)?.title === title) out.at(-1)!.data.push(r);
    else out.push({ title, data: [r] });
  }
  return out;
}

/** Weeks (Monday first) of day numbers, null-padded to 7. month is 0-based. */
export function monthGrid(year: number, month: number): (number | null)[][] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** Local YYYY-MM-DD (date inputs, "Today" checks). */
export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** "in 45 seconds", "in 1 minute", "in 24 hours" for a Retry-After (no "1440 minutes" or "1 minutes"). */
export function waitText(sec: number | undefined): string {
  if (!sec || sec <= 0) return "in a little while";
  const [n, unit] = sec < 60 ? [sec, "second"] : sec < 3600 ? [Math.ceil(sec / 60), "minute"] : [Math.ceil(sec / 3600), "hour"];
  return `in ${n} ${unit}${n === 1 ? "" : "s"}`;
}

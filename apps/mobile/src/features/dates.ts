// Display dates: "11 Dec" (unambiguous for every locale), relative time for feeds. Pure; `now` is injectable.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "YYYY-MM-DD" is a calendar date (no timezone); anything longer is an instant.
const toDate = (s: string) => (s.length === 10 ? new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) : new Date(s));
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysBetween = (a: Date, b: Date) => Math.round((dayStart(b) - dayStart(a)) / 86_400_000);

export function shortDate(s: string, now = new Date()): string {
  const d = toDate(s);
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

export function relativeTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const mins = Math.floor((now.getTime() - d.getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const days = daysBetween(d, now);
  if (days === 0) return `${Math.floor(mins / 60)}h ago`;
  if (days === 1) return "Yesterday";
  return days < 7 ? `${days}d ago` : shortDate(iso, now);
}

export function dayLabel(iso: string, now = new Date()): string {
  const days = daysBetween(new Date(iso), now);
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

export const MONTH_NAMES = MONTHS;

/** Rate-limit lockout copy from the Retry-After seconds. */
export function retryText(sec: number | undefined): string {
  if (!sec) return "Try again in a few minutes";
  return sec < 60 ? `Try again in ${sec} s` : `Try again in ${Math.ceil(sec / 60)} min`;
}

// Small display helpers. Money stays bigint/string; dates use Intl only.
import type { Activity } from "@repo/validator/responses";

export const REPO_URL = "https://github.com/manas987/SplitGuys";

export type Tone = "owed" | "owe" | "settled";

export function balanceTone(amountMinor: string | bigint): { tone: Tone; word: string } {
  const v = BigInt(amountMinor);
  if (v > 0n) return { tone: "owed", word: "you are owed" };
  if (v < 0n) return { tone: "owe", word: "you owe" };
  return { tone: "settled", word: "settled up" };
}

const abs = (v: bigint) => (v < 0n ? -v : v);
export function sortBalances<T>(rows: T[], amount: (r: T) => string | bigint): T[] {
  return [...rows].sort((a, b) => {
    const d = abs(BigInt(amount(b))) - abs(BigInt(amount(a)));
    return d > 0n ? 1 : d < 0n ? -1 : 0;
  });
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
}

const TINTS = ["#E8EEDB", "#F6E3D3", "#E1E7F5", "#F1E1EC", "#EFE8D2", "#DDEFEA"];
export function avatarTint(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length]!;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (dayKey(d) === dayKey(now)) return "Today";
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (dayKey(d) === dayKey(y)) return "Yesterday";
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return new Intl.DateTimeFormat("en-GB", opts).format(d);
}

/** "2026-12-01" → "December 2026" (parsed as a local date, no TZ shift). */
export function monthLabel(date: string): string {
  const [y, m] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date(y!, m! - 1, 1));
}

/** "2026-12-01" → { month: "DEC", day: "1" } for expense date blocks. */
export function dateBlock(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const month = new Intl.DateTimeFormat("en-US", { month: "short" }).format(new Date(y!, m! - 1, d!));
  return { month: month.toUpperCase(), day: String(d) };
}

export function longDate(date: string): string {
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(y!, m! - 1, d!));
}

export function relativeTime(iso: string, now = new Date()): string {
  const s = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return dayLabel(iso, now);
}

/** Local YYYY-MM-DD for <input type="date"> defaults. */
export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Post-login redirect target: same-origin paths only. Resolved like the browser would (which strips tab/newline, so "/\t/evil.com" → //evil.com). */
export function safeNext(next: string | null | undefined): string {
  const base = "http://same.invalid";
  if (!next || !next.startsWith("/")) return "/dashboard";
  try {
    const u = new URL(next, base);
    if (u.origin !== base || !u.pathname.startsWith("/") || u.pathname.startsWith("//")) return "/dashboard";
    return u.pathname + u.search + u.hash;
  } catch {
    return "/dashboard";
  }
}

/** Activity money line: payments read paid/received (+ = I paid), comments carry no amount. */
export function activityEffect(type: Activity["type"], amountMinor: string): { tone: "owed" | "owe"; word: string; after?: string } | null {
  const v = BigInt(amountMinor);
  if (v === 0n || type === "comment_created") return null;
  const pay = type === "payment_created";
  const more = type === "expense_updated" ? { after: " more" } : {}; // edits carry the change, not the total
  return v > 0n ? { tone: "owed", word: pay ? "You paid " : "You get back ", ...more } : { tone: "owe", word: pay ? "You received " : "You owe ", ...more };
}

type ActivityLike = Pick<Activity, "type" | "actor" | "payload">;

/** `groupName` / `userName` come from the caller's cached lists; most payloads carry only ids. */
export function activityText(a: ActivityLike, meId: string, groupName?: string, userName?: (id: string) => string | undefined): string {
  const who = a.actor.id === meId ? "You" : a.actor.name;
  const p = a.payload as Record<string, unknown>;
  const str = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");
  const desc = str("description") ? `“${str("description")}”` : "an expense";
  const gName = str("groupName") || groupName || "";
  const inGroup = gName ? ` in ${gName}` : "";
  const theGroup = str("name") || gName || "a group";
  const uid = str("userId");
  const member = str("memberName") || str("userName") || (uid === meId ? "you" : uid && userName?.(uid)) || "someone";
  const excerpt = str("content").length > 60 ? `${str("content").slice(0, 57)}…` : str("content");
  switch (a.type) {
    case "expense_created": return `${who} added ${desc}${inGroup}`;
    case "expense_updated": return `${who} updated ${desc}${inGroup}`;
    case "expense_deleted": return `${who} deleted ${desc}${inGroup}`;
    case "expense_restored": return `${who} restored ${desc}${inGroup}`;
    case "payment_created": return `${who} recorded a payment${inGroup}`;
    case "comment_created": return `${who} commented on ${desc}${excerpt ? `: “${excerpt}”` : ""}`;
    case "group_created": return `${who} created the group ${theGroup}`;
    case "group_updated": return `${who} updated the group ${theGroup}`;
    case "group_deleted": return `${who} deleted the group ${theGroup}`;
    case "group_restored": return `${who} restored the group ${theGroup}`;
    case "member_added": return uid && uid === a.actor.id ? `${who} joined ${theGroup}` : `${who} added ${member} to ${theGroup}`;
    case "member_removed": return `${who} removed ${member} from ${theGroup}`;
    case "friend_added": return str("name") ? `${who} added ${str("name")} as a friend` : `${who} added a friend`;
    case "friend_removed": return `${who} removed a friend`;
  }
}

/** What an amount box keeps while typing: digits and one ".", commas dropped ("1,2a3.4.5" → "123.45"). */
export const amountTyped = (v: string) => {
  // maths ("10+20", "3 x 4") is kept as typed; parseMoney works it out on save
  if (/[-+*/x×÷()]/i.test(v)) return v.replace(/[^\d.+\-*/()x×÷ ]/gi, "");
  const [int, ...rest] = v.replace(/[^\d.]/g, "").split(".");
  return rest.length ? `${int}.${rest.join("")}` : int!;
};

/** Weeks of a month (Monday first) for the date picker; null = padding. Same as the mobile DateSheet's. */
export function monthGrid(year: number, month: number): (number | null)[][] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

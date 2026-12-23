// Activity feed wording, the same on web and mobile. Most payloads carry only ids, so the caller passes
// names it has cached (`groupName`, `userName`).

export type ActivityLike = { type: string; actor: { id: string; name: string }; payload: unknown };

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
/** "3 expenses, 1 payment" for an imported group (zero counts left out). */
const importedCounts = (i: { expenses: number; payments: number }) =>
  [i.expenses && plural(i.expenses, "expense"), i.payments && plural(i.payments, "payment")].filter(Boolean).join(", ");

export function activityText(a: ActivityLike, meId: string, groupName?: string, userName?: (id: string) => string | undefined): string {
  const who = a.actor.id === meId ? "You" : a.actor.name;
  const p = (a.payload ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");
  const desc = str("description") ? `“${str("description")}”` : "an expense";
  const gName = str("groupName") || groupName || "";
  const inGroup = gName ? ` in ${gName}` : "";
  const theGroup = str("name") || gName || "a group";
  const uid = str("userId");
  const member = str("memberName") || str("userName") || (uid === meId ? "you" : uid && userName?.(uid)) || "someone";
  const chars = [...str("content")]; // by code point: slicing UTF-16 cut emoji in half (hunt #95)
  const excerpt = chars.length > 60 ? `${chars.slice(0, 57).join("")}…` : str("content");
  switch (a.type) {
    case "expense_created": return `${who} added ${desc}${inGroup}`;
    case "expense_updated": return `${who} updated ${desc}${inGroup}`;
    case "expense_deleted": return `${who} deleted ${desc}${inGroup}`;
    case "expense_restored": return `${who} restored ${desc}${inGroup}`;
    case "payment_created": return `${who} recorded a payment${inGroup}`;
    case "comment_created": return `${who} commented on ${desc}${excerpt ? `: “${excerpt}”` : ""}`;
    case "group_created": {
      const i = p.imported as { expenses: number; payments: number } | undefined;
      return i ? `${who} imported ${theGroup} from Splitwise${importedCounts(i) && ` · ${importedCounts(i)}`}` : `${who} created the group ${theGroup}`;
    }
    case "group_updated": return `${who} updated the group ${theGroup}`;
    case "group_deleted": return `${who} deleted the group ${theGroup}`;
    case "group_restored": return `${who} restored the group ${theGroup}`;
    case "member_added": return uid && uid === a.actor.id ? `${who} joined ${theGroup}` : `${who} added ${member} to ${theGroup}`;
    case "member_removed": return uid && uid === a.actor.id ? `${who} left ${theGroup}` : `${who} removed ${member} from ${theGroup}`;
    case "friend_added": return uid === meId ? `${who} added you as a friend` : str("name") ? `${who} added ${str("name")} as a friend` : `${who} added a friend`;
    case "friend_removed": return `${who} removed a friend`;
    default: return `${who} made a change`;
  }
}

/**
 * Activity money line: payments read paid/received (+ = I paid). Edits and deletes move the balance, so they say so:
 * "You get back $5" for a deleted debt, or "You owe $3 more" when you're owed less, were false (hunt #11).
 */
export function activityEffect(type: string, amountMinor: string): { tone: "owed" | "owe"; word: string; after?: string } | null {
  const v = BigInt(amountMinor);
  if (v === 0n || type === "comment_created") return null;
  const tone = v > 0n ? "owed" : "owe";
  if (type === "expense_updated" || type === "expense_deleted") return { tone, word: v > 0n ? "+" : "−", after: " to your balance" };
  const pay = type === "payment_created";
  return v > 0n ? { tone, word: pay ? "You paid " : "You get back " } : { tone, word: pay ? "You received " : "You owe " };
}

/** Feed rows (newest first) that should offer Restore: the newest delete/restore of each expense, if it is a delete. */
export function restorableIds(items: { id: string; type: string; expenseId: string | null }[]): Set<string> {
  const seen = new Set<string>();
  const out = new Set<string>();
  for (const a of items) {
    if (!a.expenseId || (a.type !== "expense_deleted" && a.type !== "expense_restored") || seen.has(a.expenseId)) continue;
    seen.add(a.expenseId);
    if (a.type === "expense_deleted") out.add(a.id);
  }
  return out;
}

/** Activity feed filter chips (web + mobile). */
export const ACTIVITY_FILTERS = { all: "All", expenses: "Expenses", payments: "Payments", comments: "Comments" } as const;
export type ActivityFilter = keyof typeof ACTIVITY_FILTERS;
export const activityMatches = (f: ActivityFilter, t: string) =>
  f === "all" || (f === "expenses" && t.startsWith("expense_")) || (f === "payments" && t === "payment_created") || (f === "comments" && t === "comment_created");

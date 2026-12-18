// Pure display mappers. Sign convention everywhere: + = owed to me.
import { isApiError, NetworkError, type Activity, type Debt, type Money, type UserStatus } from "@repo/api-client";
import { amountText, type AmountTone } from "@/ui/amountFormat";

export function balanceWords(m: Money): string {
  const v = BigInt(m.amountMinor);
  if (v === 0n) return "settled up";
  return `${v > 0n ? "you are owed" : "you owe"} ${amountText(v, m.currencyCode)}`;
}

export const nonZero = (ms: Money[]) => ms.filter((m) => BigInt(m.amountMinor) !== 0n);

export function debtText(d: Debt, me: string, nameOf: (id: string) => string): string {
  const amt = amountText(d.amountMinor, d.currencyCode);
  if (d.fromUserId === me) return `You owe ${nameOf(d.toUserId)} ${amt}`;
  if (d.toUserId === me) return `${nameOf(d.fromUserId)} owes you ${amt}`;
  return `${nameOf(d.fromUserId)} owes ${nameOf(d.toUserId)} ${amt}`;
}

const VERBS: Partial<Record<Activity["type"], string>> = {
  expense_created: "added", expense_updated: "updated", expense_deleted: "deleted",
  expense_restored: "restored", comment_created: "commented on",
};
const GROUP_VERBS: Partial<Record<Activity["type"], string>> = {
  group_created: "created", group_updated: "updated", group_deleted: "deleted", group_restored: "restored",
};
const OTHER: Partial<Record<Activity["type"], string>> = {
  payment_created: "recorded a payment", member_added: "added a member", member_removed: "removed a member",
  friend_added: "added a friend", friend_removed: "removed a friend",
};

export function activityText(a: Activity, me: string): string {
  const who = a.actor.id === me ? "You" : a.actor.name;
  const p = a.payload as { description?: string; name?: string; userId?: string };
  if (a.type === "member_added" && p.userId === a.actor.id) return `${who} joined the group`;
  if (VERBS[a.type]) return `${who} ${VERBS[a.type]} "${p.description ?? "an expense"}"`;
  if (GROUP_VERBS[a.type]) return `${who} ${GROUP_VERBS[a.type]} the group "${p.name ?? ""}"`;
  return `${who} ${OTHER[a.type] ?? "did something"}`;
}

export function effectText({ type, myEffect: m }: Pick<Activity, "type" | "myEffect">): { text: string; tone: AmountTone } | null {
  if (!m || BigInt(m.amountMinor) === 0n || type === "comment_created") return null;
  const owed = BigInt(m.amountMinor) > 0n;
  const amt = amountText(m.amountMinor, m.currencyCode);
  // Payment effect: + = I paid (I'm owed more), - = they paid me.
  if (type === "payment_created") return { text: `${owed ? "you paid" : "you received"} ${amt}`, tone: "settled" };
  const more = type === "expense_updated" ? " more" : ""; // edits carry the change, not the total
  return { text: `${owed ? "you get back" : "you owe"} ${amt}${more}`, tone: owed ? "owed" : "owe" };
}

const monthFmt = (iso: string) => {
  const [y, m] = iso.split("-").map(Number);
  return new Date(y!, m! - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
};

export function groupByMonth<T extends { date: string }>(rows: T[]): { title: string; data: T[] }[] {
  const out: { title: string; data: T[] }[] = [];
  for (const r of rows) {
    const title = monthFmt(r.date);
    if (out.at(-1)?.title === title) out.at(-1)!.data.push(r);
    else out.push({ title, data: [r] });
  }
  return out;
}

export const isoDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function payerSummary(payer: string, me: string, nameOf: (id: string) => string): string {
  if (payer === "multi") return "Paid by multiple people";
  return `Paid by ${payer === me ? "you" : nameOf(payer)}`;
}

export function errorMessage(e: unknown): string | null {
  if (!e) return null;
  if (isApiError(e)) return e.message;
  if (e instanceof NetworkError) return "Can't reach the server. Check your connection.";
  return "Something went wrong";
}

// Subtitle for a person row. Deleted users carry a placeholder email (deleted+<id>@invalid): never show it.
export function userMeta(u: { email: string; status: UserStatus }): string {
  if (u.status === "deleted") return "Account deleted";
  return u.status === "invited" ? `${u.email} · invited` : u.email;
}

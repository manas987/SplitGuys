// One email to someone added by an address that had no account yet (their invited placeholder was just
// created), so they know to sign up. Each address is mailed at most once: later adds find the placeholder.
import type { Db } from "../db/client";
import { env } from "../env";
import { createHash } from "node:crypto";
import { rateLimit } from "../security/rateLimit";
import { bg, sendMail } from "./mail";

export type Invitee = { email: string; name: string };

// Anti-spam caps. Past any of them people are still added, just not mailed.
const DAY = 24 * 3_600_000;
/** Per inviter. */
export const INVITE_LIMIT = { limit: 10, windowMs: DAY };
/** Per address, across all inviters. */
export const RECIPIENT_LIMIT = { limit: 3, windowMs: 7 * DAY };
/** The whole app. */
export const GLOBAL_LIMIT = { limit: 200, windowMs: DAY };

// Names are typed by the sender and land in a stranger's inbox: no links (schemes, www, domains, IPs),
// no control or invisible characters, short.
const LINKS = /\S*:\/\/\S*|\bwww\.\S*|(?:[\p{L}\p{N}_-]+[.。])+\p{L}{2,}(?:[/?#:]\S*)?|\b\d{1,3}(?:\.\d{1,3}){3}\S*/giu;
function cleanName(s: string, fallback: string): string {
  const t = s.normalize("NFKC").replace(/\p{Cc}+/gu, " ").replace(/\p{Cf}+/gu, "").replace(LINKS, "").replace(/\s+/g, " ").trim();
  // Combining marks can hide a domain ("evil.c\u0301om"); names in many scripts need them, so only refuse a match.
  if (new RegExp(LINKS.source, "iu").test(t.replace(/\p{M}+/gu, ""))) return fallback;
  return [...t].slice(0, 60).join("").trim() || fallback;
}

/**
 * The per-address cap key: aliases count as one address (a+x@, a.b@gmail), and only a hash is stored, so the
 * rate-limit table keeps no email address (privacy page, account deletion).
 */
export function recipientKey(email: string): string {
  let [local = "", domain = ""] = email.trim().toLowerCase().split("@");
  local = local.split("+")[0]!;
  if (domain === "gmail.com" || domain === "googlemail.com") (local = local.replace(/\./g, "")), (domain = "gmail.com");
  return `invite-to:${createHash("sha256").update(`${local}@${domain}`).digest("hex")}`;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function inviteEmail(to: string, inviterName: string, groupName: string | null) {
  const inviter = cleanName(inviterName, "Someone");
  const group = groupName === null ? null : cleanName(groupName, "a group");
  const link = `${env().APP_ORIGIN}/login?email=${encodeURIComponent(to)}`;
  const what = group ? `added you to ${group} on SplitGuys` : "added you on SplitGuys";
  const text = [
    `${inviter} ${what}, an app for splitting shared expenses.`,
    "",
    `Sign in with ${to} to see what you share. Everything is already there.`,
    link,
  ].join("\n");
  const html =
    `<p>${esc(inviter)} ${group ? `added you to <b>${esc(group)}</b> on SplitGuys` : "added you on SplitGuys"}, an app for splitting shared expenses.</p>` +
    `<p>Sign in with ${esc(to)} to see what you share. Everything is already there.</p>` +
    `<p><a href="${esc(link)}">Open SplitGuys</a></p>`;
  return { to, subject: `${inviter} ${what}`.replace(/[\r\n]+/g, " "), text, html };
}

/**
 * Call after the transaction that created the placeholders has committed. Mails go out after the response.
 * Never throws: the people are already added, so a mail problem must not turn that into a 500.
 */
export async function sendInvites(db: Db, inviterId: string, people: Invitee[], group: string | null): Promise<void> {
  if (!people.length) return;
  await sendAll(db, inviterId, people, group).catch((e) => console.error("[mail] invites not sent:", (e as Error).message));
}

async function sendAll(db: Db, inviterId: string, people: Invitee[], group: string | null): Promise<void> {
  const { rows } = await db.query<{ name: string }>("SELECT name FROM users WHERE id = $1", [inviterId]);
  const inviter = rows[0]?.name ?? "Someone";
  for (const p of people) {
    // In this order: a capped sender must not use up the address's or the app's allowance.
    const caps = [
      [`invite-mail:${inviterId}`, INVITE_LIMIT],
      [recipientKey(p.email), RECIPIENT_LIMIT],
      ["invite-mail-all", GLOBAL_LIMIT],
    ] as const;
    let capped: string | undefined;
    for (const [key, limit] of caps)
      if (!(await rateLimit(key, limit, db)).ok) {
        capped = key.split(":")[0];
        break;
      }
    if (capped) {
      console.info(`[mail] ${capped} cap reached; not mailing an invite from ${inviterId}`);
      continue;
    }
    const m = inviteEmail(p.email, inviter, group);
    bg.after(() => sendMail(m).catch((e) => console.error("[mail] invite send failed:", (e as Error).message)));
  }
}

// One email to someone added by an address that had no account yet (their invited placeholder was just
// created), so they know to sign up. Each address is mailed at most once: later adds find the placeholder.
import type { Db } from "../db/client";
import { env } from "../env";
import { rateLimit } from "../security/rateLimit";
import { bg, sendMail } from "./mail";

export type Invitee = { email: string; name: string };

/** Per inviter, so the app can't be used to mail strangers in bulk. Past it people are still added, unmailed. */
export const INVITE_LIMIT = { limit: 20, windowMs: 24 * 3_600_000 };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function inviteEmail(to: string, inviter: string, group: string | null) {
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

/** Call after the transaction that created the placeholders has committed. Mails go out after the response. */
export async function sendInvites(db: Db, inviterId: string, people: Invitee[], group: string | null): Promise<void> {
  if (!people.length) return;
  const { rows } = await db.query<{ name: string }>("SELECT name FROM users WHERE id = $1", [inviterId]);
  const inviter = rows[0]?.name ?? "Someone";
  for (const p of people) {
    if (!(await rateLimit(`invite-mail:${inviterId}`, INVITE_LIMIT, db)).ok) {
      console.info(`[mail] invite cap reached for ${inviterId}; not mailing ${p.email}`);
      continue;
    }
    const m = inviteEmail(p.email, inviter, group);
    bg.after(() => sendMail(m).catch((e) => console.error("[mail] invite send failed:", (e as Error).message)));
  }
}

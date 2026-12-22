import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";

export const BASE_URL = "http://localhost:3100";
export type SeedUser = "alice" | "bob" | "carol" | "dave";
export const SEED_USERS: SeedUser[] = ["alice", "bob", "carol", "dave"];

/** The e2e server writes every email here as JSON (playwright.config MAIL_OUTBOX_DIR; cleared by global-setup). */
export const OUTBOX_DIR = "./.data/outbox-e2e";
const outboxPath = fileURLToPath(new URL(`../${OUTBOX_DIR}`, import.meta.url));

type Mail = { to: string; subject: string; text: string; createdAt: string };
const outbox = (): Mail[] =>
  existsSync(outboxPath) ? readdirSync(outboxPath).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(outboxPath, f), "utf8")) as Mail) : [];

/**
 * The sign-in code in the newest mail to `to` sent after `since` (ms). Polls: the server mails after responding.
 * Plain loop (not expect.poll) so global-setup can use it too.
 */
export async function codeFor(to: string, since = 0): Promise<string> {
  for (let i = 0; i < 100; i++) {
    const m = outbox().filter((x) => x.to === to && Date.parse(x.createdAt) >= since).at(-1);
    const code = m?.text.match(/\b(\d{6})\b/)?.[1];
    if (code) return code;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no sign-in code mailed to ${to}`);
}

/** Every mail sent to `to` so far (polls until at least one arrives). */
export async function mailsTo(to: string): Promise<Mail[]> {
  await expect.poll(() => outbox().filter((x) => x.to === to).length).toBeGreaterThan(0);
  return outbox().filter((x) => x.to === to);
}

export const authFile = (user: SeedUser) =>
  fileURLToPath(new URL(`../.data/e2e-auth/${user}.json`, import.meta.url));

type Member = { id: string; name: string };
type GroupDetail = { id: string; name: string; members: Member[] };
type Expense = { id: string; description: string };

/** JSON call as the page's logged-in user. Origin header satisfies the CSRF check (§9). */
export async function api<T = unknown>(page: Page, method: string, path: string, data?: unknown): Promise<T> {
  const res = await page.request.fetch(`/api${path}`, { method, data, headers: { Origin: BASE_URL } });
  if (!res.ok()) throw new Error(`${method} /api${path} -> ${res.status()} ${await res.text()}`);
  return (res.status() === 204 ? undefined : await res.json()) as T;
}

let seq = 0;
export const uniq = (label: string) => `${label} ${Date.now().toString(36)}${seq++}`;

/** Fresh group owned by the page user (alice) plus `n` invited members, isolated from seed data. */
export async function makeGroup(page: Page, n: number, opts: { simplify?: boolean; currency?: string } = {}) {
  const me = await api<Member>(page, "GET", "/me");
  let group = await api<GroupDetail>(page, "POST", "/groups", {
    name: uniq("E2E group"),
    type: "other",
    defaultCurrency: opts.currency ?? "INR",
  });
  const members: Member[] = [];
  for (let i = 1; i <= n; i++) {
    const email = `${uniq(`m${i}`).replace(/\s/g, "-")}@e2e.test`;
    group = await api<GroupDetail>(page, "POST", `/groups/${group.id}/members`, { email, name: `Member ${i}` });
    members.push(group.members.find((m) => m.name === `Member ${i}`)!); // emails aren't returned (U-20)
  }
  if (opts.simplify !== undefined) await api(page, "PATCH", `/groups/${group.id}`, { simplifyDebts: opts.simplify });
  return { id: group.id, name: group.name, me, members };
}

export const today = () => new Date().toISOString().slice(0, 10);

/** Equal-split expense paid by `payerId`, amount as a minor-unit string. */
export function addExpenseApi(page: Page, groupId: string, description: string, amountMinor: string,
  payerId: string, userIds: string[], currencyCode = "INR") {
  return api<Expense>(page, "POST", "/expenses", {
    groupId, description, currencyCode, amountMinor, date: today(),
    payers: [{ userId: payerId, amountMinor }],
    split: { type: "equal", userIds },
  });
}

export async function findGroup(page: Page, name: string) {
  const groups = await api<GroupDetail[]>(page, "GET", "/groups");
  const g = groups.find((x) => x.name === name);
  if (!g) throw new Error(`group ${name} not found`);
  return api<GroupDetail>(page, "GET", `/groups/${g.id}`);
}

/** Member id by (case-insensitive) name; other people's emails aren't returned. */
export const memberId = (g: GroupDetail, name: string) => g.members.find((m) => m.name.toLowerCase() === name.toLowerCase())!.id;

export async function openBalances(page: Page, groupId: string) {
  await page.goto(`/groups/${groupId}`);
  await page.getByTestId("group-tab-balances").click();
  // Loaded, so a "0" (row absent) check can't pass just because nothing has rendered yet.
  await page.getByTestId("group-balances").waitFor();
}

/** Member's net in one currency. "0" means the row is absent or shows 0 (zero balances may be omitted). */
export async function expectBalance(page: Page, userId: string, currency: string, minor: string) {
  const sel = `[data-testid="group-balance-${userId}-${currency}"]`;
  if (minor === "0") await expect(page.locator(`${sel}:not([data-minor="0"])`)).toHaveCount(0);
  else await expect(page.locator(sel)).toHaveAttribute("data-minor", minor);
}

/** Signs in through the /login UI: email → emailed code (+ name when the account is new). */
export async function signInUi(page: Page, email: string, name?: string) {
  const since = Date.now();
  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-submit").click();
  const code = await codeFor(email, since);
  await page.getByTestId("auth-code").fill(code);
  if (name) await page.getByTestId("auth-name").fill(name);
  await page.getByTestId("auth-submit").click();
}

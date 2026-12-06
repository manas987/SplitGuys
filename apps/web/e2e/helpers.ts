import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";

export const BASE_URL = "http://localhost:3100";
export const PASSWORD = "Password123!";
export type SeedUser = "alice" | "bob" | "carol" | "dave";
export const SEED_USERS: SeedUser[] = ["alice", "bob", "carol", "dave"];

/** The e2e server writes every email here as JSON (playwright.config MAIL_OUTBOX_DIR; cleared by global-setup). */
export const OUTBOX_DIR = "./.data/outbox-e2e";
const outboxPath = fileURLToPath(new URL(`../${OUTBOX_DIR}`, import.meta.url));

/** Newest password-reset link mailed to `to`; polls because the server sends after responding. */
export async function resetLinkFor(to: string): Promise<string> {
  let link: string | undefined;
  await expect.poll(() => {
    if (!existsSync(outboxPath)) return undefined;
    const mails = readdirSync(outboxPath).sort().map((f) => JSON.parse(readFileSync(join(outboxPath, f), "utf8")) as { to: string; text: string });
    link = mails.filter((m) => m.to === to).at(-1)?.text.match(/https?:\/\/\S+\/reset-password\?token=\S+/)?.[0];
    return link;
  }, { timeout: 10_000 }).toBeTruthy();
  return link!;
}

export const authFile = (user: SeedUser) =>
  fileURLToPath(new URL(`../.data/e2e-auth/${user}.json`, import.meta.url));

type Member = { id: string; name: string; email: string };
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
    members.push(group.members.find((m) => m.email === email)!);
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

export const memberId = (g: GroupDetail, email: string) => g.members.find((m) => m.email === email)!.id;

export async function openBalances(page: Page, groupId: string) {
  await page.goto(`/groups/${groupId}`);
  await page.getByTestId("group-tab-balances").click();
}

/** Member's net in one currency. "0" means the row is absent or shows 0 (zero balances may be omitted). */
export async function expectBalance(page: Page, userId: string, currency: string, minor: string) {
  const sel = `[data-testid="group-balance-${userId}-${currency}"]`;
  if (minor === "0") await expect(page.locator(`${sel}:not([data-minor="0"])`)).toHaveCount(0);
  else await expect(page.locator(sel)).toHaveAttribute("data-minor", minor);
}

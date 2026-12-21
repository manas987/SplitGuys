// T-03: whole user journeys that unit tests can't cover end to end.
import { expect, test } from "@playwright/test";
import { BASE_URL, addExpenseApi, api, authFile, makeGroup, uniq } from "./helpers";

type Balance = { currencyCode: string; amountMinor: string };

test("invite link: someone outside the group opens it, joins, and lands in the group", async ({ page, browser }) => {
  const g = await makeGroup(page, 0);
  const { code } = await api<{ code: string }>(page, "POST", `/groups/${g.id}/invite`);
  const carol = await browser.newContext({ storageState: authFile("carol") });
  const cp = await carol.newPage();
  await cp.goto(`${BASE_URL}/join/${code}`);
  await expect(cp.getByTestId("join-group-name")).toHaveText(g.name);
  await cp.getByTestId("join-submit").click();
  await expect(cp).toHaveURL(new RegExp(`/groups/${g.id}$`));
  await expect(cp.getByTestId("group-title")).toHaveText(g.name);
  await carol.close();
});

test("offline: an expense added with no connection shows as saving, then syncs when back online", async ({ page, context }) => {
  const g = await makeGroup(page, 1);
  const description = uniq("Offline chai");
  await page.goto(`/groups/${g.id}`);
  await expect(page.getByText("Nothing to split yet")).toBeVisible(); // list loaded (and cached) before the drop
  await page.getByTestId("group-add-expense").click();
  await expect(page.getByTestId("add-expense-modal")).toBeVisible();
  await context.setOffline(true); // connection drops while the form is open
  await page.getByTestId("expense-description").fill(description);
  await page.getByTestId("expense-amount").fill("120.00");
  await page.getByTestId("expense-save").click();
  const row = page.getByTestId(`expense-row-${description}`);
  await expect(row).toHaveAttribute("data-saving", "true");
  await context.setOffline(false);
  await expect(row).not.toHaveAttribute("data-saving", "true", { timeout: 15_000 });
  const list = await api<{ items: { description: string }[] }>(page, "GET", `/expenses?groupId=${g.id}`);
  expect(list.items.map((e) => e.description)).toContain(description);
});

test("friend → split → settle: add a friend, split a bill with them, settle up, balance is zero", async ({ page }) => {
  const email = `${uniq("pal").replace(/\s/g, "-")}@e2e.test`;
  await page.goto("/friends");
  await page.getByTestId("add-friend-button").click();
  await page.getByTestId("friend-email-input").fill(email);
  await page.getByTestId("friend-name-input").fill("Pal Friend");
  await page.getByTestId("friend-add-submit").click();
  await page.getByTestId("friend-row").filter({ hasText: "Pal Friend" }).click();
  await expect(page.getByTestId("friend-title")).toHaveText("Pal Friend");
  const friendId = page.url().split("/").pop()!.split("?")[0]!;

  await page.getByTestId("friend-add-expense").click();
  await page.getByTestId("expense-description").fill(uniq("Pizza"));
  await page.getByTestId("expense-amount").fill("100.00");
  await page.getByTestId("expense-save").click();
  await expect(page.getByTestId("add-expense-modal")).toBeHidden();
  const owed = (await api<{ balances: Balance[] }>(page, "GET", `/friends/${friendId}`)).balances;
  expect(owed.find((b) => BigInt(b.amountMinor) !== 0n)?.amountMinor).toBe("5000"); // they owe me half

  await page.getByTestId("friend-settle").click();
  await expect(page.getByTestId("settle-amount")).toHaveValue("50.00");
  await page.getByTestId("settle-save").click();
  await expect(page.getByTestId("settle-modal")).toBeHidden();
  await expect.poll(async () =>
    (await api<{ balances: Balance[] }>(page, "GET", `/friends/${friendId}`)).balances.every((b) => BigInt(b.amountMinor) === 0n),
  ).toBe(true);
});

test("Splitwise CSV upload: pick the file, map people, import → a new group with the right balances", async ({ page }) => {
  const tag = uniq("CSV").replace(/\s/g, "-");
  // Same shape as a real Splitwise export, made-up rows. Alice paid 300 split with Bob; Bob paid Alice back 50.
  const csv = `Date,Description,Category,Cost,Currency,Alice,Bob\n\n` +
    `2026-09-12,Groceries ${tag},Groceries,300.00,INR,150.00,-150.00\n` +
    `2026-09-14,Bob paid Alice,Payment,50.00,INR,-50.00,50.00\n\n` +
    `2026-12-13,Total balance, , ,INR,100.00,-100.00\n`;
  await page.goto("/import");
  await page.getByTestId("import-file").setInputFiles({ name: `${tag}_2026-12-13_export.csv`, mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByTestId("import-person")).toHaveCount(2);
  await page.getByTestId("import-submit").click();
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
  const groupId = page.url().split("/").pop()!;
  const detail = await api<{ members: { id: string; name: string }[] }>(page, "GET", `/groups/${groupId}`);
  const alice = detail.members.find((m) => m.name === "Alice")!.id;
  await page.getByTestId("group-tab-balances").click();
  await expect(page.getByTestId(`group-balance-${alice}-INR`)).toHaveAttribute("data-minor", "10000");
});

test("offline: the sidebar Add expense button still opens the form", async ({ page, context }) => {
  const g = await makeGroup(page, 1);
  await page.goto(`/groups/${g.id}`);
  await expect(page.getByText("Nothing to split yet")).toBeVisible();
  await context.setOffline(true);
  await page.getByTestId("sidebar-add-expense").click();
  await expect(page.getByTestId("add-expense-modal")).toBeVisible();
  await page.goBack(); // Back closes it (one history entry, ours)
  await expect(page.getByTestId("add-expense-modal")).toBeHidden();
  await context.setOffline(false);
});

test("closing a deep-linked drawer after Back/Back never leaves the app", async ({ page }) => {
  const g = await makeGroup(page, 1);
  const both = [g.me.id, g.members[0]!.id];
  const x = await addExpenseApi(page, g.id, uniq("Deep X"), "1000", g.me.id, both);
  const y = await addExpenseApi(page, g.id, uniq("Deep Y"), "2000", g.me.id, both);
  await page.goto(`/groups/${g.id}?expense=${x.id}`); // direct load: no entry of ours
  const drawer = page.getByTestId("expense-drawer");
  await drawer.getByRole("link", { name: g.name }).click();
  await expect(page).toHaveURL(new RegExp(`/groups/${g.id}$`));
  await page.getByTestId(`expense-row-${y.description}`).click();
  await expect(drawer).toBeVisible();
  await page.goBack(); // closes Y
  await expect(drawer).toBeHidden();
  await page.goBack(); // back on the deep-linked X
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/groups/${g.id}$`));
});

test("search: All expenses finds by text, keeps ?q= across a refresh, and says when nothing matches", async ({ page }) => {
  const g = await makeGroup(page, 1);
  const ids = [g.me.id, g.members[0]!.id];
  const [hit, miss] = [uniq("Zebra pizza"), uniq("Plain rent")];
  await addExpenseApi(page, g.id, hit, "1000", g.me.id, ids);
  await addExpenseApi(page, g.id, miss, "1000", g.me.id, ids);
  await page.goto(`${BASE_URL}/expenses`);
  await page.getByTestId("expense-search").fill(hit);
  await expect(page.getByTestId(`expense-row-${hit}`)).toBeVisible();
  await expect(page.getByTestId(`expense-row-${miss}`)).toHaveCount(0);
  await expect(page).toHaveURL(/\?q=/);
  await page.reload();
  await expect(page.getByTestId("expense-search")).toHaveValue(hit);
  await expect(page.getByTestId(`expense-row-${hit}`)).toBeVisible();
  await page.getByTestId("expense-search").fill(uniq("nothing-like-this"));
  await expect(page.getByText("No matches")).toBeVisible();
});

test("group totals: the group page shows total spent and my share (payments left out)", async ({ page }) => {
  const g = await makeGroup(page, 1);
  const ids = [g.me.id, g.members[0]!.id];
  await addExpenseApi(page, g.id, uniq("Dinner"), "100000", g.me.id, ids);
  await api(page, "POST", "/payments", { groupId: g.id, fromUserId: ids[1], toUserId: ids[0], amountMinor: "20000", currencyCode: "INR", date: "2026-12-01" });
  await page.goto(`${BASE_URL}/groups/${g.id}`);
  await expect(page.getByTestId("group-totals")).toHaveText(/Total spent ₹1,000(\.00)? · Your share ₹500(\.00)?/);
});

test("cover photo: a member adds one in settings; it shows on the group page and in the groups list, then can be removed", async ({ page }) => {
  const g = await makeGroup(page, 1);
  await page.goto(`${BASE_URL}/groups/${g.id}/settings`);
  await page.getByTestId("receipt-input").setInputFiles(new URL("../src/server/db/fixtures/receipt.jpg", import.meta.url).pathname);
  await expect(page.getByTestId("group-cover-preview")).toBeVisible();
  await page.goto(`${BASE_URL}/groups/${g.id}`);
  await expect(page.getByTestId("group-cover")).toHaveJSProperty("complete", true);
  expect(await page.getByTestId("group-cover").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await page.goto(`${BASE_URL}/groups`);
  await expect(page.getByTestId("group-cover-thumb").first()).toBeVisible();
  await page.goto(`${BASE_URL}/groups/${g.id}/settings`);
  await page.getByTestId("group-cover-remove").click();
  await page.getByRole("button", { name: "Remove" }).last().click();
  await expect(page.getByTestId("group-cover-preview")).toHaveCount(0);
});

import { expect, test } from "@playwright/test";
import { BASE_URL, authFile, findGroup, mailsTo, uniq } from "./helpers";

test("create a group and add a member by email", async ({ page }) => {
  const name = uniq("Road trip");
  const email = `${uniq("newbie").replace(/\s/g, "-")}@e2e.test`;

  await page.goto("/groups");
  await page.getByTestId("new-group-button").click();
  await page.getByTestId("group-name-input").fill(name);
  await page.getByTestId("group-create-submit").click();
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("group-title")).toHaveText(name);

  await page.goto(page.url() + "/settings");
  await page.getByTestId("member-email-input").fill(email);
  await page.getByTestId("member-name-input").fill("New Bie");
  await page.getByTestId("member-add-submit").click();
  await expect(page.getByTestId("member-row").filter({ hasText: "New Bie" })).toBeVisible(); // other people's emails aren't shown (U-20)
  const [invite, ...more] = await mailsTo(email); // new address → one invite naming the group, with a prefilled sign-in link
  expect(more).toHaveLength(0);
  expect(invite!.subject).toContain(`added you to ${name} on SplitGuys`);
  expect(invite!.text).toContain(`/login?email=${encodeURIComponent(email)}`);

  await page.goto("/groups");
  await expect(page.getByTestId("group-card").filter({ hasText: name })).toBeVisible();
});

test("stranger opening another user's group URL gets the 404 page", async ({ page, browser }) => {
  const flat = await findGroup(page, "Flat 4B"); // alice + dave only
  const bob = await browser.newContext({ storageState: authFile("bob") });
  const bobPage = await bob.newPage();
  await bobPage.goto(`${BASE_URL}/groups/${flat.id}`);
  await expect(bobPage.getByTestId("not-found")).toBeVisible();
  await expect(bobPage.getByText("Flat 4B")).toHaveCount(0);
  await bob.close();
});

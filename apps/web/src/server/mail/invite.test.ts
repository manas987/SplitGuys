import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pool } from "../db/client";
import { addFriend } from "../features/Friends/friendsService";
import { addMember } from "../features/Groups/membersService";
import { importSplitwise } from "../features/Import/importService";
import { makeGroup, makeUser, resetDb, resetRateLimits } from "../test/fixtures";
import { GLOBAL_LIMIT, INVITE_LIMIT, RECIPIENT_LIMIT, inviteEmail, recipientKey, sendInvites } from "./invite";
import { bg } from "./mail";

let dir: string;
const saved = { outbox: process.env.MAIL_OUTBOX_DIR, after: bg.after };
const tasks: Promise<unknown>[] = [];
beforeAll(() => {
  bg.after = (task) => void tasks.push(Promise.resolve().then(task));
});
afterAll(() => {
  bg.after = saved.after;
  saved.outbox === undefined ? delete process.env.MAIL_OUTBOX_DIR : (process.env.MAIL_OUTBOX_DIR = saved.outbox);
});
beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
  dir = mkdtempSync(join(tmpdir(), "outbox-"));
  process.env.MAIL_OUTBOX_DIR = dir;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

type Sent = { to: string; subject: string; text: string; html: string };
async function mails(): Promise<Sent[]> {
  await Promise.all(tasks);
  return readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
}

test("template: subject names the inviter (and group); names are escaped in html; link prefills the email", () => {
  expect(inviteEmail("a+b@x.co", "Manas", null).subject).toBe("Manas added you on SplitGuys");
  const m = inviteEmail("a+b@x.co", "<b>Ma</b>", "Goa & <Trip>");
  expect(m.subject).toBe("<b>Ma</b> added you to Goa & <Trip> on SplitGuys");
  expect(m.html).not.toContain("<b>Ma</b>");
  expect(m.html).toContain("&lt;b&gt;Ma&lt;/b&gt;");
  expect(m.html).toContain("Goa &amp; &lt;Trip&gt;");
  expect(m.text).toContain("/login?email=a%2Bb%40x.co");
  expect(m.to).toBe("a+b@x.co");
});

test("addFriend: a new email gets one invite; active users and existing placeholders get none", async () => {
  const [a, b, active] = [await makeUser({ name: "Asha" }), await makeUser({ name: "Ben" }), await makeUser({ name: "Act" })];
  await addFriend(pool(), a.id, { email: "new@example.com", name: "Newbie" });
  await addFriend(pool(), a.id, { email: active.email });
  await addFriend(pool(), b.id, { email: "new@example.com" }); // same placeholder, other inviter
  const sent = await mails();
  expect(sent.map((m) => [m.to, m.subject])).toEqual([["new@example.com", "Asha added you on SplitGuys"]]);
});

test("addMember by a new email: the invite names the group", async () => {
  const a = await makeUser({ name: "Asha" });
  const g = await makeGroup(a, []);
  await addMember(pool(), a.id, g.id, { email: "m@example.com", name: "Mem" });
  const [m] = await mails();
  expect(m!.to).toBe("m@example.com");
  expect(m!.subject).toContain("Asha added you to ");
});

const CSV = `Date,Description,Category,Cost,Currency,Asha Rao,Ben Ali,Chen Wu
2026-09-12,Groceries run,Groceries,300.00,INR,-100.00,200.00,-100.00

2026-12-13,Total balance, , ,INR,-100.00,200.00,-100.00`;

test("import: one invite per new person; a failed import sends none", async () => {
  const a = await makeUser({ name: "Ben" });
  const people = [{ kind: "email", email: "asha@example.com", name: "Asha" }, { kind: "me" }, { kind: "email", email: "chen@example.com", name: "Chen" }] as const;
  await expect(importSplitwise(pool(), a.id, { csv: CSV, groupName: "Trip", people: [{ kind: "email", email: "x@example.com", name: "X" }, { kind: "email", email: a.email, name: "Me" }, { kind: "me" }] })).rejects.toThrow();
  expect(await mails()).toEqual([]);
  await importSplitwise(pool(), a.id, { csv: CSV, groupName: "Trip", people: [...people] });
  const sent = await mails();
  expect(sent.map((m) => m.to).sort()).toEqual(["asha@example.com", "chen@example.com"]);
  expect(sent.every((m) => m.subject === "Ben added you to Trip on SplitGuys")).toBe(true);
});

test(`cap: past ${INVITE_LIMIT.limit} invites a day the person is still added, without an email`, async () => {
  const a = await makeUser({ name: "Asha" });
  for (let i = 0; i <= INVITE_LIMIT.limit; i++) await addFriend(pool(), a.id, { email: `p${i}@example.com`, name: `P${i}` });
  expect(await mails()).toHaveLength(INVITE_LIMIT.limit);
  const { rows } = await pool().query("SELECT 1 FROM users WHERE email = $1", [`p${INVITE_LIMIT.limit}@example.com`]);
  expect(rows).toHaveLength(1);
});

test("sender cap is 10 a day", () => expect(INVITE_LIMIT).toEqual({ limit: 10, windowMs: 86_400_000 }));

test("one address gets at most 3 invites a week, whoever sends them and however it is written", async () => {
  expect(RECIPIENT_LIMIT).toEqual({ limit: 3, windowMs: 7 * 86_400_000 });
  for (const email of ["v@example.com", "V@Example.com", " v@example.com ", "v@EXAMPLE.com"]) {
    const sender = await makeUser();
    await sendInvites(pool(), sender.id, [{ email, name: "V" }], null);
  }
  expect(await mails()).toHaveLength(RECIPIENT_LIMIT.limit);
});

test("app-wide cap a day; past it the person is still added", async () => {
  expect(GLOBAL_LIMIT).toEqual({ limit: 200, windowMs: 86_400_000 });
  await pool().query("INSERT INTO rate_limits (key, reset_at, count) VALUES ('invite-mail-all', now() + interval '1 day', $1)", [GLOBAL_LIMIT.limit]);
  const a = await makeUser();
  const friend = await addFriend(pool(), a.id, { email: "late@example.com", name: "Late" });
  expect(friend.user.name).toBe("Late");
  expect(await mails()).toEqual([]);
});

test("sender-chosen names can't carry links or control characters into the email", () => {
  const m = inviteEmail("v@example.com", "Win at http://evil.example/x now\u0007\u202e", "Claim www.bad.io or pay.evil.co.in/go, 10.0.0.1 ＥＶＩＬ．com " + "z".repeat(100));
  for (const bad of ["http", "www", "evil", "bad.io", "10.0.0.1", "\u0007", "\u202e", "EVIL.com", "z".repeat(61)]) {
    expect(m.subject).not.toContain(bad);
    expect(m.html.replaceAll("v%40example.com", "").replace(/<a href="[^"]*">/, "")).not.toContain(bad);
  }
  expect(m.subject).toStartWith("Win at now added you to Claim or");
  expect(inviteEmail("v@example.com", "evil.com", "http://x.io").subject).toBe("Someone added you to a group on SplitGuys");
  expect(inviteEmail("v@example.com", "J. R. O'Neil", "Flat 4.5").subject).toBe("J. R. O'Neil added you to Flat 4.5 on SplitGuys");
});

test("hunt #57/#62: aliases share one recipient key, and the key holds no email address", () => {
  expect(recipientKey("A.B+promo@GMail.com")).toBe(recipientKey("ab@googlemail.com"));
  expect(recipientKey("x+1@corp.io")).toBe(recipientKey("x@corp.io"));
  expect(recipientKey("x@corp.io")).not.toContain("corp");
});

test("hunt #57: a domain hidden with combining marks is not mailed as a name", () => {
  expect(inviteEmail("t@x.io", "evil.c\u0301om", null).subject.startsWith("Someone ")).toBe(true);
  expect(inviteEmail("t@x.io", "Anaïs नमस्ते", null).subject.startsWith("Anaïs नमस्ते ")).toBe(true);
});

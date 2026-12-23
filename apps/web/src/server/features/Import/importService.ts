// Import a Splitwise "Export as spreadsheet" file as a new group. Parsing and share-rebuilding live in
// @repo/core (splitwiseCsv); this file maps people, writes everything in one transaction, and records
// the file's hash so the same export can't be imported twice.
import { createHash } from "node:crypto";
import { type SwFile, checkTotals, computeShares, parseSplitwiseCsv, swShares } from "@repo/core";
import type { ImportPerson, ImportSplitwiseInput } from "@repo/validator";
import type { ImportPreview, ImportResult } from "@repo/validator/responses";
import type { z } from "zod";
import { type Db, withTx } from "../../db/client";
import { badRequest, conflict, notEligible } from "../../http/errors";
import { FRIEND_IDS, areFriends, befriend, lockActiveUsers } from "../shared/access";
import { logActivity } from "../shared/activity";
import { type Invitee, sendInvites } from "../../mail/invite";
import { findOrInvite } from "../shared/users";
import { writeExpense } from "../Expenses/expenseWrite";

type Person = z.output<typeof ImportPerson>;
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
/**
 * The file's fingerprints: [content, legacy]. Content leaves out the "Total balance" rows, which carry the export
 * date, so downloading the same export again is still a duplicate (hunt #71). Legacy = the whole-file hash that
 * imports before this change were stored under; new imports store the content one.
 */
const hashesOf = (csv: string, f: SwFile): [string, string] => [
  sha(JSON.stringify({ people: f.people, rows: f.rows }, (_, v) => (typeof v === "bigint" ? String(v) : v))),
  sha(csv.replace(/\r\n/g, "\n").trim()),
];

function parse(csv: string): SwFile {
  try {
    return parseSplitwiseCsv(csv);
  } catch (e) {
    throw badRequest(e instanceof Error ? e.message : "Couldn't read this file");
  }
}

async function existingImport(db: Db, me: string, hashes: string[]): Promise<string | null> {
  const { rows } = await db.query<{ groupId: string }>(
    `SELECT i.group_id AS "groupId" FROM imports i JOIN groups g ON g.id = i.group_id
     WHERE i.user_id = $1 AND i.file_hash = ANY($2::text[]) AND g.deleted_at IS NULL
       AND EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id AND m.user_id = $1)`, // not a group I left (hunt #71)
    [me, hashes],
  );
  return rows[0]?.groupId ?? null;
}

export async function previewSplitwise(db: Db, me: string, csv: string): Promise<ImportPreview> {
  const f = parse(csv);
  const { rows: who } = await db.query<{ id: string; name: string; me: boolean }>(
    `SELECT u.id, u.name, u.id = $1 AS me FROM users u WHERE u.id = $1 OR u.id IN (${FRIEND_IDS})`,
    [me],
  );
  const dates = f.rows.map((r) => r.date).sort();
  return {
    people: f.people.map((name) => {
      const m = who.filter((u) => norm(u.name) === norm(name));
      const hit = m.length === 1 ? m[0]! : undefined; // ambiguous names get no suggestion
      return { name, suggestion: !hit ? null : hit.me ? { kind: "me" } : { kind: "user", userId: hit.id } };
    }),
    expenses: f.rows.filter((r) => !r.payment).length,
    payments: f.rows.filter((r) => r.payment).length,
    skipped: f.skipped.slice(0, 200), // a junk file can't make a huge response
    dates: dates.length ? { from: dates[0]!, to: dates.at(-1)! } : null,
    totals: [...f.totals].map(([currencyCode, a]) => ({ currencyCode, amounts: a.map(String) })),
    // Only "exactly" when nothing with money in it was skipped (e.g. a currency we don't support).
    totalsMatch: checkTotals(f).length === 0 && !f.droppedMoney,
    alreadyImported: await existingImport(db, me, hashesOf(csv, f)),
  };
}

async function resolve(c: Db, me: string, people: Person[], invited: Invitee[]): Promise<string[]> {
  if (people.filter((p) => p.kind === "me").length !== 1) throw badRequest("Pick which person in the file is you");
  const ids: string[] = [];
  for (const p of people) {
    if (p.kind === "me") ids.push(me);
    else if (p.kind === "user") {
      if (p.userId === me) throw badRequest("Pick which person in the file is you");
      if (!(await areFriends(c, me, p.userId))) throw notEligible("You can only pick your friends");
      ids.push(p.userId);
    } else {
      const u = await findOrInvite(c, p.email, p.name, invited);
      if (u.id === me) throw badRequest("Pick which person in the file is you");
      await befriend(c, me, u.id);
      ids.push(u.id);
    }
  }
  if (new Set(ids).size !== ids.length) throw badRequest("Two people in the file are matched to the same person");
  return ids;
}

/** ponytail: one transaction, a few queries per row; fine for thousands of rows, batch the inserts if files grow. */
export async function importSplitwise(db: Db, me: string, i: z.output<typeof ImportSplitwiseInput>): Promise<ImportResult> {
  const f = parse(i.csv);
  if (i.people.length !== f.people.length) throw badRequest(`The file has ${f.people.length} people; match each of them`);
  if (!f.rows.length) throw badRequest("Nothing to import in this file");
  const hashes = hashesOf(i.csv, f);
  const hash = hashes[0];
  if (await existingImport(db, me, hashes)) throw conflict("ALREADY_IMPORTED", "You've already imported this file");
  const counts = new Map<string, number>();
  for (const r of f.rows) counts.set(r.currencyCode, (counts.get(r.currencyCode) ?? 0) + 1);
  const currency = [...counts].sort((a, b) => b[1] - a[1])[0]![0];

  const invited: Invitee[] = [];
  const payments = f.rows.filter((r) => r.payment).length;
  const groupId = await withTx(async (c) => {
    // Same person + same file waits here, then sees the first import (a double submit makes one group).
    await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`import:${me}:${hash}`]);
    if (await existingImport(c, me, hashes)) throw conflict("ALREADY_IMPORTED", "You've already imported this file");
    const ids = await resolve(c, me, i.people, invited);
    await lockActiveUsers(c, ids); // a picked friend deleting their account meanwhile wins (hunt #71)
    const { rows } = await c.query<{ id: string }>(
      "INSERT INTO groups (name, type, default_currency, created_by) VALUES ($1, 'other', $2, $3) RETURNING id",
      [i.groupName, currency, me],
    );
    const gid = rows[0]!.id;
    await c.query("INSERT INTO group_members (group_id, user_id) SELECT $1, unnest($2::uuid[])", [gid, ids]);
    for (const r of f.rows) {
      const s = swShares(r, ids);
      const payers = s.shares.filter((x) => x.paidMinor > 0n).map((x) => ({ userId: x.userId, amountMinor: x.paidMinor }));
      const entries = s.shares.filter((x) => x.owedMinor > 0n).map((x) => ({ userId: x.userId, amountMinor: x.owedMinor }));
      // Same check as a typed expense (sums, payers, participants), so a bad row is a clear 400, not a DB trigger error.
      const shares = s.payment ? s.shares : computeShares({ amountMinor: s.amountMinor, payers, split: { type: "exact", entries } });
      const str = (xs: typeof payers) => xs.map((x) => ({ userId: x.userId, amountMinor: String(x.amountMinor) }));
      await writeExpense(c, me, {
        groupId: gid, description: s.payment ? "Payment" : r.description, category: r.category, details: s.payment ? r.description : null,
        amountMinor: s.amountMinor, currencyCode: r.currencyCode, date: r.date,
        splitType: s.payment ? "payment" : "exact", splitInput: { payers: str(payers), split: { type: "exact", entries: str(entries) } }, shares,
      });
    }
    await c.query(
      `INSERT INTO imports (user_id, file_hash, group_id) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, file_hash) DO UPDATE SET group_id = EXCLUDED.group_id, created_at = now()`,
      [me, hash, gid],
    );
    // One summary line, not one per row: a big import would flood everyone's Activity.
    const imported = { expenses: f.rows.length - payments, payments };
    await logActivity(c, { actorId: me, type: "group_created", groupId: gid, payload: { name: i.groupName, imported }, visibleTo: ids });
    return gid;
  });
  await sendInvites(db, me, invited, i.groupName);
  return { groupId, expenses: f.rows.length - payments, payments, skipped: f.skipped.length };
}

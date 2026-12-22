// Demo data (spec §8). Truncates first, so it is idempotent. Built through the services, so
// shares come from core's computeShares and activities/friendships are written like real usage.
import { readFileSync } from "node:fs";
import { ExpenseInput, PaymentInput } from "@repo/validator";
import type pg from "pg";
import { createComment } from "../features/Comments/commentsService";
import { createExpense } from "../features/Expenses/expensesService";
import { addMember, createGroup } from "../features/Groups/groupsService";
import { createPayment } from "../features/Payments/paymentsService";
import { uploadReceipt } from "../features/Receipts/receiptsService";
import { befriend } from "../features/shared/access";
import { deleteFile } from "../storage";

const LOCAL = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "postgres", "db"]);

/** Why seeding must not run here (it TRUNCATEs every table and deletes stored files), or null if safe. */
export function seedRefusal(e: Record<string, string | undefined>): string | null {
  if (e.NODE_ENV === "production") return "refusing to seed in production";
  if (e.BLOB_READ_WRITE_TOKEN) return "refusing to seed with BLOB_READ_WRITE_TOKEN set (it would delete real receipt files)";
  const host = URL.canParse(e.DATABASE_URL ?? "") ? new URL(e.DATABASE_URL!).hostname : "";
  if (!LOCAL.has(host) && e.SEED_ALLOW_REMOTE !== host)
    return `refusing to seed: database host "${host}" is not local (set SEED_ALLOW_REMOTE=${host} if you really mean it)`;
  return null;
}

export async function seed(db: pg.Pool): Promise<void> {
  const refusal = seedRefusal(process.env);
  if (refusal) throw new Error(refusal);
  const old = await db
    .query<{ k: string }>("SELECT storage_key AS k FROM receipts UNION ALL SELECT cover_key FROM groups WHERE cover_key IS NOT NULL")
    .catch(() => ({ rows: [] as { k: string }[] }));
  for (const r of old.rows) await deleteFile(r.k);
  const { rows: tables } = await db.query<{ t: string }>(
    "SELECT quote_ident(tablename) AS t FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'",
  );
  await db.query(`TRUNCATE ${tables.map((r) => r.t).join(", ")} CASCADE`);

  const u: Record<string, string> = {};
  for (const [name, currency] of [["Alice", "INR"], ["Bob", "USD"], ["Carol", "USD"], ["Dave", "USD"]] as const) {
    const { rows } = await db.query<{ id: string }>(
      "INSERT INTO users (email, name, default_currency) VALUES ($1, $2, $3) RETURNING id",
      [`${name.toLowerCase()}@example.com`, name, currency],
    );
    u[name.toLowerCase()] = rows[0]!.id;
  }
  const { alice, bob, carol, dave } = u as Record<"alice" | "bob" | "carol" | "dave", string>;
  for (const [a, b] of [[alice, bob], [alice, carol], [bob, carol], [alice, dave]]) await befriend(db, a!, b!);

  const goa = await createGroup(db, alice, { name: "Goa Trip", type: "trip", defaultCurrency: "INR", memberIds: [bob, carol] });
  const withErin = await addMember(db, alice, goa.id, { email: "erin@example.com", name: "Erin" }); // + alice–erin friendship
  const erin = withErin.members.find((m) => m.name === "Erin")!.id;
  const flat = await createGroup(db, alice, { name: "Flat 4B", type: "home", defaultCurrency: "USD", memberIds: [dave] });

  const add = (by: string, o: Record<string, unknown>) =>
    createExpense(db, by, ExpenseInput.parse({ groupId: null, currencyCode: "USD", date: "2026-12-01", ...o }));
  const paid = (userId: string, amountMinor: string) => ({ userId, amountMinor });

  const hotel = await add(alice, {
    groupId: goa.id, description: "Hotel", category: "general", currencyCode: "INR", amountMinor: "900000", date: "2026-11-20",
    payers: [paid(alice, "900000")], split: { type: "equal", userIds: [alice, bob, carol] },
  });
  // One payer per expense: Bob and Carol each paid part of the scuba trip (same 2:1:1:1 shares, same nets as one ₹6,000 bill).
  const scubaShares = { type: "shares" as const, entries: [{ userId: alice, shares: 2 }, { userId: bob, shares: 1 }, { userId: carol, shares: 1 }, { userId: erin, shares: 1 }] };
  await add(alice, { groupId: goa.id, description: "Scuba", currencyCode: "INR", amountMinor: "400000", date: "2026-11-21", payers: [paid(bob, "400000")], split: scubaShares });
  await add(alice, { groupId: goa.id, description: "Scuba gear", currencyCode: "INR", amountMinor: "200000", date: "2026-11-21", payers: [paid(carol, "200000")], split: scubaShares });
  await add(alice, {
    groupId: goa.id, description: "Dinner", amountMinor: "9000", date: "2026-11-22", payers: [paid(alice, "9000")],
    split: { type: "percent", entries: [{ userId: alice, basisPoints: 5000 }, { userId: bob, basisPoints: 2500 }, { userId: carol, basisPoints: 2500 }] },
  });
  await add(dave, {
    groupId: flat.id, description: "Rent", amountMinor: "120000", date: "2026-12-01", payers: [paid(dave, "120000")],
    split: { type: "exact", entries: [{ userId: alice, amountMinor: "60000" }, { userId: dave, amountMinor: "60000" }] },
  });
  await createPayment(db, alice, PaymentInput.parse({
    groupId: flat.id, fromUserId: alice, toUserId: dave, amountMinor: "30000", currencyCode: "USD", date: "2026-12-03",
  }));
  await add(bob, {
    description: "Movie", amountMinor: "3000", date: "2026-12-05", payers: [paid(bob, "3000")],
    split: { type: "equal", userIds: [alice, bob] },
  });
  await createComment(db, bob, hotel.id, "Great place, thanks for booking!");
  const jpeg = new Uint8Array(readFileSync(new URL("./fixtures/receipt.jpg", import.meta.url)));
  await uploadReceipt(db, alice, hotel.id, jpeg);
}

if (import.meta.main) {
  const { pool } = await import("./client");
  await seed(pool());
  console.log("seeded: alice|bob|carol|dave@example.com (sign in with the emailed code: see .data/outbox)");
  await pool().end();
}

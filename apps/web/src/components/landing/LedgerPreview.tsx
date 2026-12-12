// Landing-page product shot: the app's own ExpenseRow over sample data. Shares, the balance and the
// suggested payments are all computed with @repo/core, so the numbers always add up.
import { formatMoney, netOf, simplifyDebts, splitEqual } from "@repo/core";
import type { Expense, PublicUser } from "@repo/validator/responses";
import { Avatar, AvatarStack } from "../Avatar";
import { ExpenseRow } from "../ExpenseRow";
import { ME, PEOPLE as PEOPLE_IDS, TRIP, nameOf as name } from "./trip";

const PEOPLE: PublicUser[] = PEOPLE_IDS.map(([id, name]) => ({ id, name, email: "", status: "active" }));
const ids = PEOPLE.map((p) => p.id);

function sample(description: string, category: string, payer: string, total: bigint, date: string): Expense {
  const owed = splitEqual(total, ids);
  const shares = ids.map((id) => ({ userId: id, paidMinor: id === payer ? total : 0n, owedMinor: owed.get(id)! }));
  const wire = (n: bigint) => n.toString();
  return {
    id: description, groupId: "goa", description, details: null, category, amountMinor: wire(total), currencyCode: "INR", date,
    isPayment: false, splitType: "equal", splitInput: null, users: PEOPLE, receipt: null, commentsCount: 0,
    shares: shares.map((s) => ({ userId: s.userId, paidMinor: wire(s.paidMinor), owedMinor: wire(s.owedMinor) })),
    myNetMinor: wire(netOf(shares).get(ME) ?? 0n),
    createdBy: payer, updatedBy: payer, createdAt: "", updatedAt: "", deletedAt: null, deletedBy: null,
  };
}

export const PREVIEW: Expense[] = [
  sample(TRIP.dinner.what, "dining_out", TRIP.dinner.by, TRIP.dinner.total, TRIP.dinner.date),
  sample(TRIP.scuba.what, "sports", TRIP.scuba.by, TRIP.scuba.total, TRIP.scuba.date),
  sample(TRIP.villa.what, "hotel", TRIP.villa.by, TRIP.villa.total, TRIP.villa.date),
];

const nets = new Map<string, bigint>();
for (const e of PREVIEW) for (const s of e.shares) nets.set(s.userId, (nets.get(s.userId) ?? 0n) + BigInt(s.paidMinor) - BigInt(s.owedMinor));
export const MY_NET = nets.get(ME) ?? 0n;
const payments = simplifyDebts(new Map([...nets].filter(([, v]) => v !== 0n)), "INR");

/** `data-balance` lets the receipt pile count the balance up as the card assembles. */
export function LedgerPreview({ className }: { className?: string }) {
  return (
    <section aria-label="Product preview" className={className}>
      {/* inert: a picture of the app, not controls you can tab into. */}
      <div inert className="overflow-hidden rounded-xl border border-border bg-surface text-left shadow-3">
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
          <div>
            <p className="font-semibold">{TRIP.name}</p>
            <p className="text-[13px] text-muted">{PEOPLE.length} people · INR</p>
          </div>
          <AvatarStack users={PEOPLE} size={32} />
        </div>
        <div className="px-5 pt-5">
          <p className="micro text-muted">Your balance</p>
          <p className="mt-1 font-display text-[32px] leading-[38px]">
            You are owed <span data-balance className="text-owed-display tabular-nums">{formatMoney(MY_NET, "INR")}</span>
          </p>
        </div>
        <div className="mt-4 divide-y divide-border border-y border-border">
          {PREVIEW.map((e) => <ExpenseRow key={e.id} expense={e} meId={ME} />)}
        </div>
        <div className="px-5 py-4">
          <p className="micro mb-2 text-muted">Suggested payments</p>
          <ul className="space-y-2">
            {payments.map((d) => (
              <li key={d.fromUserId + d.toUserId} className="flex items-center gap-2 text-[14px]">
                <Avatar user={PEOPLE.find((p) => p.id === d.fromUserId)!} size={24} />
                <span className="flex-1">
                  <b className="font-semibold">{name(d.fromUserId)}</b> pays <b className="font-semibold">{d.toUserId === ME ? "you" : name(d.toUserId)}</b>
                </span>
                <span className="font-semibold tabular-nums">{formatMoney(d.amountMinor, "INR")}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

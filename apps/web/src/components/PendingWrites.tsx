"use client";
// Writes saved on this device but not yet confirmed by the server. Balances only move once they sync.
import { type PendingWrite, usePendingWrites } from "@repo/api-client/react";
import { CloudUpload } from "lucide-react";
import { MoneyText } from "./MoneyText";

export function PendingWritesView({ writes }: { writes: PendingWrite[] }) {
  if (writes.length === 0) return null;
  return (
    <section data-testid="pending-writes" className="mb-6">
      <h3 className="micro mb-2 px-1 text-muted">Waiting to sync</h3>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-dashed border-border bg-surface">
        {writes.map((w) => (
          <li key={w.key} className="flex items-center gap-3 px-4 py-3 text-[15px]">
            <CloudUpload className="size-4 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate">{w.description}</span>
            {w.amountMinor && w.currencyCode && <MoneyText minor={w.amountMinor} currency={w.currencyCode} className="text-muted" />}
          </li>
        ))}
      </ul>
    </section>
  );
}

export const PendingWrites = ({ only }: { only?: { groupId?: string; friendId?: string } }) => (
  <PendingWritesView writes={usePendingWrites(only)} />
);

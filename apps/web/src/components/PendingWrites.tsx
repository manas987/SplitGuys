"use client";
// Writes not yet confirmed by the server: "Saving…" online, "Waiting to sync" offline. Balances only move once they land.
import { dismissWrite, type PendingWrite, useOnline, usePendingWrites } from "@repo/api-client/react";
import { useQueryClient } from "@tanstack/react-query";
import { CloudUpload, TriangleAlert, X } from "lucide-react";
import { MoneyText } from "./MoneyText";

type Props = { writes: PendingWrite[]; online?: boolean; onDismiss?: (key: number) => void };

export function PendingWritesView({ writes, online = false, onDismiss }: Props) {
  if (writes.length === 0) return null;
  return (
    <section data-testid="pending-writes" className="mb-6">
      <h3 className="micro mb-2 px-1 text-muted">{writes.every((w) => w.failed) ? "Couldn't save" : online ? "Saving…" : "Waiting to sync"}</h3>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-dashed border-border bg-surface">
        {writes.map((w) => (
          <li key={w.key} className="flex items-center gap-3 px-4 py-3 text-[15px]">
            {w.failed ? <TriangleAlert className="size-4 shrink-0 text-owe" /> : <CloudUpload className="size-4 shrink-0 animate-pulse text-muted" />}
            <span className="min-w-0 flex-1 truncate">
              {w.description}
              {w.failed && <span className="block text-[13px] text-owe">Couldn&apos;t save: {w.failed}</span>}
            </span>
            {w.amountMinor && w.currencyCode && <MoneyText minor={w.amountMinor} currency={w.currencyCode} className="text-muted" />}
            {w.failed && onDismiss && (
              <button type="button" aria-label="Dismiss" onClick={() => onDismiss(w.key)} className="rounded p-1 text-muted hover:text-text">
                <X className="size-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PendingWrites({ only }: { only?: { groupId?: string; friendId?: string } }) {
  const qc = useQueryClient();
  // Adds, edits and deletes show in place in the lists; this lists queued comments and anything the server
  // refused for good (with the reason and Dismiss), which no longer shows in the lists.
  const writes = usePendingWrites(only).filter((w) => w.kind === "comment" || w.final);
  return <PendingWritesView writes={writes} online={useOnline()} onDismiss={(k) => dismissWrite(qc, k)} />;
}

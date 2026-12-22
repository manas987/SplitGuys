"use client";
// Drawer receipt: a 96px thumbnail that opens full size, with Replace / Remove beside it.
// The drop zone only shows while there is no receipt.
import { useDeleteReceipt, useUploadReceipt } from "@repo/api-client/react";
import type { Receipt } from "@repo/validator/responses";
import { useState } from "react";
import { RECEIPT_TYPES, ReceiptUploader, receiptProblem } from "./ReceiptUploader";
import { Button, buttonStyles } from "./ui/button";
import { useConfirm } from "./ConfirmDialog";
import { toast } from "../lib/toast";

/** `readOnly`: deleted expense or gone group, where every write is refused (hunt #64): view only. */
export function ReceiptPanel({ expenseId, description, receipt, readOnly }: { expenseId: string; description: string; receipt: Receipt | null; readOnly?: boolean }) {
  const upload = useUploadReceipt();
  const remove = useDeleteReceipt();
  const [problem, setProblem] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();
  const askRemove = () => ask({ title: "Remove receipt?", body: "The photo is deleted. You can add a new one later.", confirmLabel: "Remove",
    onConfirm: () => remove.mutate(expenseId, { onSuccess: () => toast("Receipt removed"), onError: () => toast("Couldn't remove the receipt. Try again.") }) });
  const take = (file: File | undefined) => {
    if (!file) return;
    const p = receiptProblem(file);
    setProblem(p);
    if (!p) upload.mutate({ expenseId, file });
  };
  const error = problem ?? upload.error?.message;

  if (readOnly && !receipt) return null;
  return (
    <section>
      <h3 className="micro mb-2 text-muted">Receipt</h3>
      {receipt ? (
        <div className="flex items-center gap-4">
          <a href={receipt.url} target="_blank" rel="noreferrer" title="Open full size" className="block size-24 shrink-0 overflow-hidden rounded-md border border-border bg-bg-subtle transition hover:shadow-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- auth-checked API image, not optimisable */}
            <img data-testid="receipt-image" src={receipt.url} alt={`Receipt for ${description}`} className="size-full object-cover" />
          </a>
          {!readOnly && <div className="flex flex-wrap gap-2">
            <label className={buttonStyles({ size: "sm", variant: "secondary", className: "cursor-pointer focus-within:ring-2 focus-within:ring-ink" })}>
              {upload.isPending ? "Uploading…" : "Replace"}
              <input data-testid="receipt-input" type="file" disabled={upload.isPending} accept={RECEIPT_TYPES.join(",")} className="sr-only" onChange={(e) => (take(e.target.files?.[0]), (e.target.value = ""))} />
            </label>
            <Button size="sm" variant="danger" loading={remove.isPending} onClick={askRemove}>Remove</Button>
          </div>}
        </div>
      ) : (
        <ReceiptUploader busy={upload.isPending} label="Add a receipt" onFile={(file) => upload.mutate({ expenseId, file })} />
      )}
      {error && <p className="mt-1 text-[13px] text-danger">{error}</p>}
      {dialog}
    </section>
  );
}

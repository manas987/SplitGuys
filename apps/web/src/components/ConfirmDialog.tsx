"use client";
// Small 400px confirmation (design-system "Confirmations"): Cancel left, solid red action right.
import { useState, type ReactNode } from "react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

type Body = { body: ReactNode; confirmLabel: string; onConfirm: () => void; onClose: () => void };

export function ConfirmBody({ body, confirmLabel, onConfirm, onClose }: Body) {
  return (
    <div className="space-y-6 px-6 pb-6 pt-1">
      <p className="text-muted">{body}</p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="danger-solid" data-testid="confirm-ok" onClick={() => (onConfirm(), onClose())}>{confirmLabel}</Button>
      </div>
    </div>
  );
}

type Ask = { title: string; body: ReactNode; confirmLabel: string; onConfirm: () => void };

/** `ask({...})` opens the dialog; render `dialog` once in the component. */
export function useConfirm() {
  const [pending, setPending] = useState<Ask | null>(null);
  const close = () => setPending(null);
  const dialog = pending && (
    <Dialog open onClose={close} title={pending.title} width={400} testId="confirm-dialog">
      <ConfirmBody body={pending.body} confirmLabel={pending.confirmLabel} onConfirm={pending.onConfirm} onClose={close} />
    </Dialog>
  );
  return { ask: setPending, dialog };
}

"use client";
// Group settings: cover photo preview with Replace / Remove, or a drop zone when there is none. Any member may change it.
import { useRemoveGroupCover, useUploadGroupCover } from "@repo/api-client/react";
import type { GroupDetail } from "@repo/validator/responses";
import { useState } from "react";
import { toast } from "../lib/toast";
import { useConfirm } from "./ConfirmDialog";
import { RECEIPT_TYPES, ReceiptUploader, receiptProblem } from "./ReceiptUploader";
import { Button, buttonStyles } from "./ui/button";

export function GroupCoverPanel({ g }: { g: GroupDetail }) {
  const upload = useUploadGroupCover();
  const remove = useRemoveGroupCover();
  const [problem, setProblem] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();
  const send = (file: File) => upload.mutate({ groupId: g.id, file }, { onSuccess: () => toast("Cover photo updated") });
  const take = (file: File | undefined) => {
    if (!file) return;
    const p = receiptProblem(file);
    setProblem(p);
    if (!p) send(file);
  };
  const askRemove = () => ask({ title: "Remove cover photo?", body: "Everyone in the group sees the default cover again.", confirmLabel: "Remove",
    onConfirm: () => remove.mutate(g.id, { onSuccess: () => { toast("Cover photo removed"); upload.reset(); setProblem(null); /* an old upload error no longer applies */ }, onError: () => toast("Couldn't remove the photo. Try again.") }) });
  const error = problem ?? upload.error?.message;
  return (
    <div>
      {g.coverUrl ? (
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- auth-checked API image, not optimisable */}
          <img data-testid="group-cover-preview" src={g.coverUrl} alt="" className="h-24 w-40 shrink-0 rounded-md border border-border object-cover" />
          <div className="flex flex-wrap gap-2">
            <label className={buttonStyles({ size: "sm", variant: "secondary", className: "cursor-pointer focus-within:ring-2 focus-within:ring-ink" })}>
              {upload.isPending ? "Uploading…" : "Replace"}
              <input data-testid="group-cover-input" type="file" disabled={upload.isPending} accept={RECEIPT_TYPES.join(",")} className="sr-only" onChange={(e) => (take(e.target.files?.[0]), (e.target.value = ""))} />
            </label>
            <Button size="sm" variant="danger" data-testid="group-cover-remove" loading={remove.isPending} onClick={askRemove}>Remove</Button>
          </div>
        </div>
      ) : (
        <ReceiptUploader busy={upload.isPending} label="Add a cover photo" onFile={send} />
      )}
      {error && <p className="mt-1 text-[13px] text-danger">{error}</p>}
      {dialog}
    </div>
  );
}

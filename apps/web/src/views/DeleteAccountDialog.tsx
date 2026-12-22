"use client";
// Account → Delete account: confirmed with an emailed code, irreversible. Success clears the session and lands on /?deleted=1.
import { isApiError } from "@repo/api-client";
import { CACHE_KEY, useAuthStart, useDeleteAccount } from "@repo/api-client/react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";
import { Field, Input } from "../components/ui/field";
import { leaveTo } from "../lib/api";
import { wait } from "./AuthForm";

export function deleteMessage(e: unknown): { text: string; settle?: true } {
  if (isApiError(e, "INVALID_CODE")) return { text: "That code is wrong or has expired. Send a new one." };
  if (isApiError(e, "BALANCES_NOT_SETTLED")) return { text: "Settle up with everyone before deleting your account.", settle: true };
  if (isApiError(e, "RATE_LIMITED")) return { text: `Too many attempts. Try again ${wait(e.retryAfterSec)}.` };
  if (isApiError(e, "VALIDATION_ERROR")) return { text: "Enter the 6-digit code." };
  if (isApiError(e)) return { text: "Something went wrong on our side. Try again." };
  return { text: "Couldn't reach the server. Try again." };
}

export const DeleteConsequences = () => (
  <ul className="space-y-1.5 text-muted [&_li]:ml-5 [&_li]:list-disc">
    <li>You&apos;ll leave all your groups and friends lists.</li>
    <li>Expenses you shared stay in other people&apos;s history, shown as &ldquo;Deleted user&rdquo;.</li>
    <li>You must be settled up with everyone first.</li>
    <li>This can&apos;t be undone.</li>
  </ul>
);

export function DeleteAccountDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const del = useDeleteAccount();
  const send = useAuthStart();
  const [code, setCode] = useState("");
  const err = del.error ?? send.error;
  const msg = err && deleteMessage(err);

  return (
    <Dialog open onClose={onClose} title="Delete your account?" width={400} testId="delete-dialog">
      <form
        noValidate
        className="space-y-5 px-6 pb-6 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 6) del.mutate({ code }, { onSuccess: () => { localStorage.removeItem(CACHE_KEY); leaveTo("/?deleted=1"); } });
        }}
      >
        <DeleteConsequences />
        {!send.isSuccess ? (
          <Button data-testid="delete-send-code" variant="ghost" className="w-full" loading={send.isPending}
            onClick={() => send.mutate({ email })}>
            Email me a confirmation code
          </Button>
        ) : (
          <>
            <Field label="Code" hint={`Sent to ${email}. It expires in 10 minutes.`}>
              <Input data-testid="delete-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
                value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} aria-invalid={Boolean(msg)} />
            </Field>
            <button type="button" data-testid="delete-resend" disabled={send.isPending}
              onClick={() => (del.reset(), setCode(""), send.mutate({ email }))}
              className="text-[13px] font-semibold underline underline-offset-4 disabled:opacity-50">
              Send a new code
            </button>
          </>
        )}
        {msg && (
          <p role="alert" data-testid="delete-error" className="rounded-md bg-danger-bg px-4 py-2.5 text-[13px] text-danger">
            {msg.text}
            {msg.settle && <> <Link href="/dashboard" data-testid="delete-settle-link" className="font-semibold underline underline-offset-4">See balances</Link></>}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger-solid" data-testid="delete-submit" disabled={code.length !== 6} loading={del.isPending || del.isSuccess}>Delete account</Button>
        </div>
      </form>
    </Dialog>
  );
}

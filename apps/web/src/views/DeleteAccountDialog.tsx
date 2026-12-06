"use client";
// Account → Delete account: password-confirmed, irreversible. Success clears the session and lands on /?deleted=1.
import { isApiError } from "@repo/api-client";
import { useDeleteAccount } from "@repo/api-client/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Dialog } from "../components/ui/dialog";
import { Field, Input } from "../components/ui/field";
import { wait } from "./ForgotPasswordView";

export function deleteMessage(e: unknown): { text: string; settle?: true } {
  if (isApiError(e, "INVALID_CREDENTIALS")) return { text: "That password isn't right." };
  if (isApiError(e, "BALANCES_NOT_SETTLED")) return { text: "Settle up with everyone before deleting your account.", settle: true };
  if (isApiError(e, "RATE_LIMITED")) return { text: `Too many attempts. Try again ${wait(e.retryAfterSec)}.` };
  if (isApiError(e, "VALIDATION_ERROR")) return { text: "Enter your password." };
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

export function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const del = useDeleteAccount();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const msg = del.error && deleteMessage(del.error);

  return (
    <Dialog open onClose={onClose} title="Delete your account?" width={400} testId="delete-dialog">
      <form
        noValidate
        className="space-y-5 px-6 pb-6 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (password) del.mutate({ password }, { onSuccess: () => router.replace("/?deleted=1") });
        }}
      >
        <DeleteConsequences />
        <Field label="Your password">
          <Input data-testid="delete-password" type="password" autoComplete="current-password" maxLength={128} autoFocus
            value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={Boolean(msg)} />
        </Field>
        {msg && (
          <p role="alert" data-testid="delete-error" className="rounded-md bg-danger-bg px-4 py-2.5 text-[13px] text-danger">
            {msg.text}
            {msg.settle && <> <Link href="/dashboard" data-testid="delete-settle-link" className="font-semibold underline underline-offset-4">See balances</Link></>}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger-solid" data-testid="delete-submit" disabled={!password} loading={del.isPending || del.isSuccess}>Delete account</Button>
        </div>
      </form>
    </Dialog>
  );
}

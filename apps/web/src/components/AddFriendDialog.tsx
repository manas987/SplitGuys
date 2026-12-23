"use client";
import { isApiError } from "@repo/api-client";
import { useAddFriend } from "@repo/api-client/react";
import { useState } from "react";
import { toast } from "../lib/toast";
import { Button } from "./ui/button";
import { Field, FormError, Input } from "./ui/field";
import { Dialog } from "./ui/dialog";

export function AddFriendDialog({ onClose }: { onClose: () => void }) {
  const add = useAddFriend();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open onClose={onClose} title="Add a friend" width={400} description="If they aren't on SplitGuys yet, we'll email them an invite.">
      <form
        className="space-y-4 px-6 pb-6 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          add.mutate(
            { email: email.trim(), ...(name.trim() ? { name: name.trim() } : {}) },
            {
              onSuccess: (f) => (toast(`${f.user.name} added`), onClose()),
              onError: (err) =>
                setError(isApiError(err, "ALREADY_FRIENDS") ? "You're already friends." : isApiError(err) && /^Name is required/.test(err.message) ? "They're new here. Add their name too." : isApiError(err) ? err.message : "Couldn't add them."),
            },
          );
        }}
      >
        <Field label="Email"><Input data-testid="friend-email-input" type="email" required autoFocus data-autofocus value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Name (if they're new)"><Input data-testid="friend-name-input" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <FormError>{error}</FormError>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" data-testid="friend-add-submit" loading={add.isPending} arrow>Add friend</Button>
        </div>
      </form>
    </Dialog>
  );
}

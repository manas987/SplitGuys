"use client";
// Add a group member by email (creates an invited placeholder if unknown) or pick an existing friend.
import { isApiError } from "@repo/api-client";
import type { useAddMember } from "@repo/api-client/react";
import { useFriends } from "@repo/api-client/react";
import { useState } from "react";
import { toast } from "../lib/toast";
import { Button } from "./ui/button";
import { FormError, Input } from "./ui/field";
import { Chip } from "./ui/segmented";

type Props = { groupId: string; memberIds: string[]; add: ReturnType<typeof useAddMember> };

export function AddMemberForm({ groupId, memberIds, add }: Props) {
  const friends = (useFriends().data ?? []).filter((f) => !memberIds.includes(f.user.id));
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const onError = (e: unknown) => setError(isApiError(e, "ALREADY_MEMBER") ? "They're already in this group." : isApiError(e) ? e.message : "Couldn't add them.");

  return (
    <div className="space-y-3 border-t border-border px-5 py-4">
      <p className="text-[13px] font-semibold text-muted">Add someone{friends.length > 0 && ": pick a friend or add by email"}</p>
      {friends.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {friends.map((f) => (
            <Chip key={f.user.id} disabled={add.isPending} onClick={() => (setError(null), add.mutate({ groupId, input: { userId: f.user.id } }, { onSuccess: () => toast(`${f.user.name} added`), onError }))}>+ {f.user.name}</Chip>
          ))}
        </div>
      )}
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          add.mutate(
            { groupId, input: { email: email.trim(), ...(name.trim() ? { name: name.trim() } : {}) } },
            { onSuccess: () => (setEmail(""), setName(""), toast("Member added")), onError },
          );
        }}
      >
        <Input data-testid="member-email-input" type="email" required aria-label="Email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input data-testid="member-name-input" aria-label="Name (if new)" placeholder="Name (if new)" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" size="lg" data-testid="member-add-submit" loading={add.isPending} disabled={!email.trim()} className="shrink-0">Add</Button>
      </form>
      <FormError>{error}</FormError>
    </div>
  );
}

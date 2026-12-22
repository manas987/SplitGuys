"use client";
// "With you and …" row of the composer: group select, friend chips, and "+ Add person" (invite by email) so a
// brand-new user can split with someone without leaving the modal.
import { isApiError } from "@repo/api-client";
import { useAddFriend } from "@repo/api-client/react";
import type { Friend, Group } from "@repo/validator/responses";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "./ui/button";
import { Select, pillStyles } from "./ui/field";
import { Chip } from "./ui/segmented";

type Props = {
  groups: Group[];
  friends: Friend[];
  groupId: string | null;
  friendIds: string[];
  locked: boolean;
  lockedLabel: string;
  onGroup: (id: string | null) => void;
  onToggleFriend: (id: string) => void;
};

function AddPerson({ onAdded }: { onAdded: (id: string) => void }) {
  const add = useAddFriend();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!open) return <Chip data-testid="expense-add-person" onClick={() => setOpen(true)}><Plus className="size-3.5" /> Add person</Chip>;
  const submit = () =>
    !add.isPending && add.mutate(
      { email: email.trim(), ...(name.trim() ? { name: name.trim() } : {}) },
      {
        onSuccess: (f) => (onAdded(f.user.id), setOpen(false), setEmail(""), setName("")),
        onError: (e) => setError(isApiError(e, "ALREADY_FRIENDS") ? "Already a friend: pick them above." : isApiError(e, "VALIDATION_ERROR") ? "They're new here. Add their name too." : "Couldn't add them."),
      },
    );
  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <input autoFocus type="email" placeholder="Email" aria-label="Their email" value={email} onChange={(e) => setEmail(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), submit())} className={`${pillStyles} min-w-0 flex-1 font-normal`} />
      <input placeholder="Name (if new)" aria-label="Their name" value={name} onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), submit())} className={`${pillStyles} w-36 font-normal`} />
      <Button size="sm" disabled={!email.trim()} loading={add.isPending} onClick={submit}>Add</Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      {error && <p role="alert" className="basis-full text-[13px] text-danger">{error}</p>}
    </div>
  );
}

export function ComposerContext({ groups, friends, groupId, friendIds, locked, lockedLabel, onGroup, onToggleFriend }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[14px]">
      <span className="text-muted">With you and</span>
      {locked ? (
        <span className="rounded-full bg-bg-subtle px-3 py-1.5 text-[13px] font-semibold">{lockedLabel}</span>
      ) : (
        <Select pill data-testid="expense-group" aria-label="Group" value={groupId ?? ""} onChange={(e) => onGroup(e.target.value || null)}>
          <option value="">No group</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </Select>
      )}
      {!groupId && !locked && (
        <>
          {friends.map((f) => (
            <Chip key={f.user.id} active={friendIds.includes(f.user.id)} onClick={() => onToggleFriend(f.user.id)} data-testid={`expense-friend-${f.user.id}`}>
              {f.user.name}
            </Chip>
          ))}
          <AddPerson onAdded={(id) => !friendIds.includes(id) && onToggleFriend(id)} />
        </>
      )}
    </div>
  );
}

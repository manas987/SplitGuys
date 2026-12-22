"use client";
import { isApiError } from "@repo/api-client";
import { useCreateGroup, useFriends, useMe } from "@repo/api-client/react";
import { CURRENCIES, freshIdOnChange } from "@repo/core";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "./ui/button";
import { Field, FormError, Input, Select } from "./ui/field";
import { Chip } from "./ui/segmented";
import { Dialog } from "./ui/dialog";

const TYPES = [["trip", "Trip"], ["home", "Home"], ["couple", "Couple"], ["other", "Other"]] as const;

export function NewGroupDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useMe().data;
  const friends = useFriends().data ?? [];
  const create = useCreateGroup();
  const router = useRouter();
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof TYPES)[number][0]>("trip");
  const [currency, setCurrency] = useState<string | null>(null);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [idFor] = useState(() => freshIdOnChange(() => crypto.randomUUID()));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setNameError("Give the group a name.");
    if (create.isPending) return;
    const body = { name: name.trim(), type, defaultCurrency: currency ?? me?.defaultCurrency, memberIds };
    create.mutate(
      { ...body, id: idFor(body) }, // a retry after a lost response returns the same group (hunt #34)
      {
        onSuccess: (g) => (onClose(), router.push(`/groups/${g.id}`)),
        onError: (err) => setError(isApiError(err) ? err.message : "Couldn't create the group."),
      },
    );
  };

  return (
    <Dialog open={open} onClose={onClose} title="New group" width={560}>
      <form noValidate onSubmit={submit} className="space-y-5 px-6 pb-6 pt-2">
        <Field label="Group name" error={nameError}>
          <Input data-testid="group-name-input" autoFocus data-autofocus maxLength={100} value={name} onChange={(e) => (setName(e.target.value), setNameError(null))} placeholder="Goa trip, Flat 4B…" aria-invalid={Boolean(nameError)} />
        </Field>
        <div>
          <span className="mb-1.5 block text-[13px] text-muted">Type</span>
          <div className="flex flex-wrap gap-2">
            {TYPES.map(([v, l]) => <Chip key={v} active={type === v} onClick={() => setType(v)}>{l}</Chip>)}
          </div>
        </div>
        <Field label="Default currency">
          <Select value={currency ?? me?.defaultCurrency ?? "USD"} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
          </Select>
        </Field>
        {friends.length > 0 && (
          <div>
            <span className="mb-1.5 block text-[13px] text-muted">Add friends (you can add more by email later)</span>
            <div className="flex flex-wrap gap-2">
              {friends.map((f) => {
                const on = memberIds.includes(f.user.id);
                return <Chip key={f.user.id} active={on} onClick={() => setMemberIds(on ? memberIds.filter((x) => x !== f.user.id) : [...memberIds, f.user.id])}>{f.user.name}</Chip>;
              })}
            </div>
          </div>
        )}
        <FormError>{error}</FormError>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" data-testid="group-create-submit" loading={create.isPending} arrow>Create group</Button>
        </div>
      </form>
    </Dialog>
  );
}

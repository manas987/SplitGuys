"use client";
// Name/type/currency, simplify toggle (PATCH on change), members add/remove, leave, delete/restore.
// Leave / remove / delete go through ConfirmDialog; results are announced with toasts.
import { isApiError } from "@repo/api-client";
import {
  useAddMember, useDeleteGroup, useGroup, useMe, useRemoveMember, useRestoreGroup, useUpdateGroup,
} from "@repo/api-client/react";
import { CURRENCIES, userMeta } from "@repo/core";
import type { GroupDetail } from "@repo/validator/responses";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "../components/Avatar";
import { AddMemberForm } from "../components/AddMemberForm";
import { GroupCoverPanel } from "../components/GroupCoverPanel";
import { InviteLinkCard } from "../components/InviteLink";
import { useConfirm } from "../components/ConfirmDialog";
import { NotFound } from "../components/NotFound";
import { Card, PageHeader, SectionLabel } from "../components/PageHeader";
import { ErrorState, ListSkeleton } from "../components/States";
import { Button } from "../components/ui/button";
import { Field, FormError, Input, Select } from "../components/ui/field";
import { Switch } from "../components/ui/switch";
import { toast, toastUndo } from "../lib/toast";

// The server's message says which case it is (settle up first, or an expense being saved: try again).
const msg = (e: unknown) => (isApiError(e) ? e.message : "Something went wrong.");

function Details({ g }: { g: GroupDetail }) {
  const update = useUpdateGroup();
  const [name, setName] = useState(g.name);
  const [type, setType] = useState(g.type);
  const [currency, setCurrency] = useState(g.defaultCurrency);
  const dirty = name.trim() !== g.name || type !== g.type || currency !== g.defaultCurrency;
  return (
    <Card className="space-y-4 p-5">
      <Field label="Name" error={name.trim() ? null : "Give the group a name."}><Input data-testid="group-settings-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          <Select value={type} onChange={(e) => setType(e.target.value as GroupDetail["type"])}>
            {["trip", "home", "couple", "other"].map((t) => <option key={t} value={t}>{t[0]!.toUpperCase() + t.slice(1)}</option>)}
          </Select>
        </Field>
        <Field label="Default currency">
          <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((c) => <option key={c.code}>{c.code}</option>)}
          </Select>
        </Field>
      </div>
      <FormError>{update.error && msg(update.error)}</FormError>
      {/* Save appears only once something changed. */}
      {dirty && (
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => (setName(g.name), setType(g.type), setCurrency(g.defaultCurrency), update.reset())}>Discard</Button>
          <Button data-testid="group-settings-save" disabled={!name.trim()} loading={update.isPending}
            onClick={() => update.mutate({ groupId: g.id, input: {
              // Only what I changed: sending every field reverted another member's change made meanwhile (hunt #96).
              ...(name.trim() !== g.name ? { name: name.trim() } : {}), ...(type !== g.type ? { type } : {}), ...(currency !== g.defaultCurrency ? { defaultCurrency: currency } : {}),
            } }, { onSuccess: () => toast("Group updated") })}>
            Save changes
          </Button>
        </div>
      )}
    </Card>
  );
}

export function GroupSettingsView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const q = useGroup(id);
  const me = useMe().data;
  const update = useUpdateGroup();
  const remove = useRemoveMember();
  const del = useDeleteGroup();
  const restore = useRestoreGroup();
  const add = useAddMember();
  const { ask, dialog } = useConfirm();
  const [error, setError] = useState<string | null>(null);
  // A new action starts clean: the last one's error banner stayed up even after later successes (hunt #96).
  const busy = update.isPending || remove.isPending || del.isPending || restore.isPending || add.isPending;
  useEffect(() => { if (busy) setError(null); }, [busy]);

  if (isApiError(q.error, "NOT_FOUND")) return <NotFound />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending || !me) return <ListSkeleton rows={5} />;
  const g = q.data;
  const fail = (e: unknown) => setError(msg(e));
  // A deleted group is read-only until restored: every other action would only come back "Not found".
  if (g.deletedAt)
    return (
      <div className="max-w-[672px] space-y-8">
        <PageHeader
          eyebrow={<Link href={`/groups/${g.id}`} className="hit -my-2 inline-flex items-center gap-1 py-2 hover:text-text"><ArrowLeft className="size-4" /> {g.name}</Link>}
          title="Group settings"
        />
        <Card className="space-y-3 p-5">
          <p data-testid="group-deleted-note">This group was deleted. Restore it to change settings, members or the invite link.</p>
          <FormError>{error}</FormError>
          <Button variant="secondary" data-testid="group-restore" loading={restore.isPending} onClick={() => restore.mutate(g.id, { onSuccess: () => toast("Group restored"), onError: fail })}>Restore group</Button>
        </Card>
      </div>
    );
  const owes = (userId: string) => g.memberBalances.find((b) => b.userId === userId)?.balances.some((b) => b.amountMinor !== "0") ?? false;

  return (
    <div className="max-w-[672px] space-y-8">
      <PageHeader
        eyebrow={<Link href={`/groups/${g.id}`} className="hit -my-2 inline-flex items-center gap-1 py-2 hover:text-text"><ArrowLeft className="size-4" /> {g.name}</Link>}
        title="Group settings"
      />
      <section><SectionLabel>Details</SectionLabel><Details key={g.id + g.name + g.type + g.defaultCurrency} g={g} /></section>
      <section><SectionLabel>Cover photo</SectionLabel><Card className="p-5"><GroupCoverPanel g={g} /></Card></section>

      <section>
        <SectionLabel>Debts</SectionLabel>
        <Card className="flex items-center justify-between gap-4 p-5">
          <span>
            <span className="block font-semibold">Simplify group debts</span>
            <span className="block text-[13px] text-muted">Combine debts so fewer payments settle everyone up.</span>
          </span>
          <Switch data-testid="group-simplify-toggle" checked={g.simplifyDebts} disabled={update.isPending} label="Simplify group debts"
            onChange={(v) => update.mutate({ groupId: g.id, input: { simplifyDebts: v } }, { onError: fail })} />
        </Card>
      </section>

      <section>
        <SectionLabel>Members · {g.members.length}</SectionLabel>
        <Card>
          <ul className="divide-y divide-border">
            {g.members.map((m) => (
              <li key={m.id} data-testid="member-row" className="flex items-center gap-3 px-5 py-3">
                <Avatar user={m} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{m.id === me.id ? `${m.name} (you)` : m.name}</span>
                  <span className="block truncate text-[13px] text-muted">{m.id !== me.id && owes(m.id) ? "Has a balance here · settle up before removing" : userMeta(m)}</span>
                </span>
                {m.id !== me.id && (
                  <Button size="sm" variant="danger" disabled={owes(m.id)}
                    onClick={() => ask({ title: `Remove ${m.name}?`, body: `${m.name} will lose access to ${g.name}. Past expenses stay.`, confirmLabel: "Remove",
                      onConfirm: () => remove.mutate({ groupId: g.id, userId: m.id }, { onSuccess: () => toast(`${m.name} removed`), onError: fail }) })}>
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <AddMemberForm groupId={g.id} memberIds={g.members.map((m) => m.id)} add={add} />
        </Card>
      </section>
      <section>
        <SectionLabel>Invite link</SectionLabel>
        <Card><InviteLinkCard groupId={g.id} groupName={g.name} /></Card>
      </section>

      <FormError>{error}</FormError>
      <section>
        <SectionLabel>Leave or delete</SectionLabel>
        <Card className="flex flex-wrap gap-2 p-5">
          <Button variant="secondary" data-testid="group-leave"
            onClick={() => ask({ title: `Leave ${g.name}?`, body: "You'll stop seeing its expenses. Someone in the group can add you back.", confirmLabel: "Leave group",
              onConfirm: () => remove.mutate({ groupId: g.id, userId: me.id }, { onSuccess: () => (toast(`You left ${g.name}`), router.push("/groups")), onError: fail }) })}>
            Leave group
          </Button>
          <Button variant="danger" data-testid="group-delete" loading={del.isPending}
            onClick={() => ask({ title: `Delete “${g.name}”?`, body: "Everyone loses access to the group. You can undo this right after.", confirmLabel: "Delete group",
              onConfirm: () => del.mutate(g.id, { onSuccess: () => toastUndo("Group deleted", () => restore.mutate(g.id)), onError: fail }) })}>
            Delete group
          </Button>
        </Card>
      </section>
      {dialog}
    </div>
  );
}

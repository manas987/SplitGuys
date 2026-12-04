"use client";
// Name/type/currency, simplify toggle (PATCH on change), members add/remove, leave, delete/restore.
import { isApiError } from "@repo/api-client";
import {
  useAddMember, useDeleteGroup, useGroup, useMe, useRemoveMember, useRestoreGroup, useUpdateGroup,
} from "@repo/api-client/react";
import { CURRENCIES } from "@repo/core";
import type { GroupDetail } from "@repo/validator/responses";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Avatar } from "../components/Avatar";
import { AddMemberForm } from "../components/AddMemberForm";
import { NotFound } from "../components/NotFound";
import { Card, PageHeader, SectionLabel } from "../components/PageHeader";
import { ErrorState, ListSkeleton } from "../components/States";
import { Button } from "../components/ui/button";
import { Field, FormError, Input, Select } from "../components/ui/field";
import { Switch } from "../components/ui/switch";

const msg = (e: unknown) =>
  isApiError(e, "BALANCE_NOT_ZERO") ? "Settle up first: their balance in this group isn't zero." : isApiError(e) ? e.message : "Something went wrong.";

function Details({ g }: { g: GroupDetail }) {
  const update = useUpdateGroup();
  const [name, setName] = useState(g.name);
  const [type, setType] = useState(g.type);
  const [currency, setCurrency] = useState(g.defaultCurrency);
  const dirty = name.trim() !== g.name || type !== g.type || currency !== g.defaultCurrency;
  return (
    <Card className="space-y-4 p-5">
      <Field label="Name"><Input data-testid="group-settings-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></Field>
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
      <div className="flex justify-end">
        <Button data-testid="group-settings-save" disabled={!dirty || !name.trim()} loading={update.isPending}
          onClick={() => update.mutate({ groupId: g.id, input: { name: name.trim(), type, defaultCurrency: currency } })}>
          Save changes
        </Button>
      </div>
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
  const [error, setError] = useState<string | null>(null);

  if (isApiError(q.error, "NOT_FOUND")) return <NotFound />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending || !me) return <ListSkeleton rows={5} />;
  const g = q.data;
  const fail = (e: unknown) => setError(msg(e));

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader
        eyebrow={<Link href={`/groups/${g.id}`} className="inline-flex items-center gap-1 hover:text-text"><ArrowLeft className="size-4" /> {g.name}</Link>}
        title="Group settings"
      />
      <section><SectionLabel>Details</SectionLabel><Details key={g.id + g.name + g.type + g.defaultCurrency} g={g} /></section>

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
              <li key={m.id} data-testid="member-row" className="flex items-center gap-3 px-4 py-3">
                <Avatar user={m} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{m.id === me.id ? `${m.name} (you)` : m.name}</span>
                  <span className="block truncate text-[13px] text-muted">{m.email}{m.status === "invited" && " · invited"}</span>
                </span>
                {m.id !== me.id && (
                  <Button size="sm" variant="danger" onClick={() => remove.mutate({ groupId: g.id, userId: m.id }, { onError: fail })}>Remove</Button>
                )}
              </li>
            ))}
          </ul>
          <AddMemberForm groupId={g.id} memberIds={g.members.map((m) => m.id)} add={add} />
        </Card>
      </section>

      <FormError>{error}</FormError>
      <section>
        <SectionLabel>Danger zone</SectionLabel>
        <Card className="flex flex-wrap gap-2 p-5">
          <Button variant="secondary" data-testid="group-leave"
            onClick={() => remove.mutate({ groupId: g.id, userId: me.id }, { onSuccess: () => router.push("/groups"), onError: fail })}>
            Leave group
          </Button>
          {g.deletedAt ? (
            <Button variant="secondary" data-testid="group-restore" loading={restore.isPending} onClick={() => restore.mutate(g.id, { onError: fail })}>Restore group</Button>
          ) : (
            <Button variant="danger-solid" data-testid="group-delete" loading={del.isPending}
              onClick={() => confirm(`Delete “${g.name}”? You can restore it from settings.`) && del.mutate(g.id, { onError: fail })}>
              Delete group
            </Button>
          )}
        </Card>
      </section>
    </div>
  );
}

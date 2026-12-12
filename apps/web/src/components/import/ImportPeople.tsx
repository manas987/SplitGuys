"use client";
// Step 2 of the import: say who each person column in the Splitwise file is.
import type { ImportPreview } from "@repo/validator/responses";
import { useFriends } from "@repo/api-client/react";
import { Avatar } from "../Avatar";
import { Input, Select } from "../ui/field";

/** "me" | "user:<id>" | "new" (then email + name) | "" (not chosen yet). */
export type Pick = { choice: string; email: string; name: string };

export const initialPicks = (p: ImportPreview): Pick[] =>
  p.people.map(({ name, suggestion: s }) => ({ choice: !s ? "new" : s.kind === "me" ? "me" : `user:${s.userId}`, email: "", name }));

export function picksProblem(picks: Pick[]): string | null {
  if (picks.filter((p) => p.choice === "me").length !== 1) return "Pick which person is you.";
  if (picks.some((p) => p.choice === "new" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim()))) return "Add an email for everyone new.";
  const users = picks.filter((p) => p.choice.startsWith("user:")).map((p) => p.choice);
  if (new Set(users).size !== users.length) return "Two people are matched to the same friend.";
  return null;
}

export const toPeople = (picks: Pick[]) =>
  picks.map((p) =>
    p.choice === "me" ? { kind: "me" as const }
    : p.choice.startsWith("user:") ? { kind: "user" as const, userId: p.choice.slice(5) }
    : { kind: "email" as const, email: p.email.trim().toLowerCase(), name: p.name.trim() || p.email.trim() });

export function ImportPeople({ preview, picks, onChange }: { preview: ImportPreview; picks: Pick[]; onChange: (p: Pick[]) => void }) {
  const friends = useFriends().data ?? [];
  const set = (i: number, patch: Partial<Pick>) => onChange(picks.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
      {preview.people.map((person, i) => (
        <li key={i} data-testid="import-person" className="flex flex-wrap items-center gap-3 px-4 py-3">
          <Avatar user={{ id: person.name, name: person.name }} />
          <span className="min-w-28 flex-1 font-semibold">{person.name}</span>
          <div className="w-full sm:w-72">
          <Select aria-label={`Who is ${person.name}`} value={picks[i]!.choice} onChange={(e) => set(i, { choice: e.target.value })} className="w-full">
            <option value="me">This is me</option>
            {friends.map((f) => <option key={f.user.id} value={`user:${f.user.id}`}>{f.user.name} ({f.user.email})</option>)}
            {/* The suggested friend renders even before the friends list has loaded, so the select never falls back to "me". */}
            {picks[i]!.choice.startsWith("user:") && !friends.some((f) => `user:${f.user.id}` === picks[i]!.choice) && (
              <option value={picks[i]!.choice}>{person.name}</option>
            )}
            <option value="new">Someone new (invite by email)</option>
          </Select>
          </div>
          {picks[i]!.choice === "new" && (
            <div className="flex w-full gap-2">
              <Input aria-label={`${person.name}'s email`} type="email" placeholder="Their email" value={picks[i]!.email} onChange={(e) => set(i, { email: e.target.value })} />
              <Input aria-label={`${person.name}'s name`} placeholder="Name" value={picks[i]!.name} onChange={(e) => set(i, { name: e.target.value })} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

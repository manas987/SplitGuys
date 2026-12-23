// Splitwise import, step "who is everyone?": shared by the web and mobile importers.

/** "me" | "user:<id>" | "new" (then email + name). */
export type ImportPick = { choice: string; email: string; name: string };
type Suggestion = { kind: "me" } | { kind: "user"; userId: string } | null;

/** "dharma-valley_2026-12-13_export.csv" → "Dharma Valley". */
export const groupNameFromFile = (file: string) =>
  file.replace(/\.csv$/i, "").replace(/\s*\(\d+\)$/, "").replace(/_\d{4}-\d{2}-\d{2}_export$/i, "").replace(/[-_]+/g, " ").trim()
    // Word starts only: \b\w capitalised after "é" or "'" ("CafÉ", "O'Brien" → "O'Brien" was the lucky case) (hunt #72).
    .replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()).slice(0, 100) || "Imported group";

// The same shape zod's email() accepts on the server, so the preview never passes what the import refuses (hunt #72).
const EMAIL = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

export const initialPicks = (p: { people: { name: string; suggestion: Suggestion }[] }): ImportPick[] =>
  p.people.map(({ name, suggestion: s }) => ({ choice: !s ? "new" : s.kind === "me" ? "me" : `user:${s.userId}`, email: "", name }));

export function picksProblem(picks: ImportPick[]): string | null {
  if (picks.filter((p) => p.choice === "me").length !== 1) return "Pick which person is you.";
  const fresh = picks.filter((p) => p.choice === "new");
  if (fresh.some((p) => !EMAIL.test(p.email.trim()))) return "Add an email for everyone new.";
  const emails = fresh.map((p) => p.email.trim().toLowerCase());
  if (new Set(emails).size !== emails.length) return "Two people have the same email.";
  if (fresh.some((p) => (p.name.trim() || p.email.trim()).length > 100)) return "Names can be up to 100 characters.";
  const users = picks.filter((p) => p.choice.startsWith("user:")).map((p) => p.choice);
  if (new Set(users).size !== users.length) return "Two people are matched to the same friend.";
  return null;
}

export const toPeople = (picks: ImportPick[]) =>
  picks.map((p) =>
    p.choice === "me" ? { kind: "me" as const }
    : p.choice.startsWith("user:") ? { kind: "user" as const, userId: p.choice.slice(5) }
    : { kind: "email" as const, email: p.email.trim().toLowerCase(), name: p.name.trim() || p.email.trim() });

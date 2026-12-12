"use client";
// /import: bring a Splitwise group over. 1) guide + pick the exported .csv, 2) check the preview
// against Splitwise's own totals and say who everyone is, 3) import as a new group.
import { formatMoney } from "@repo/core";
import { isApiError } from "@repo/api-client";
import { useImportSplitwise, usePreviewSplitwise } from "@repo/api-client/react";
import type { ImportPreview } from "@repo/validator/responses";
import { CheckCircle2, FileUp, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ImportGuide } from "../components/import/ImportGuide";
import { ImportPeople, type Pick, initialPicks, picksProblem, toPeople } from "../components/import/ImportPeople";
import { Card, PageHeader, SectionLabel } from "../components/PageHeader";
import { Button } from "../components/ui/button";
import { Field, FormError, Input } from "../components/ui/field";
import { toast } from "../lib/toast";

/** "dharma-valley_2026-12-13_export.csv" → "Dharma Valley". */
export const groupNameFromFile = (file: string) =>
  file.replace(/\.csv$/i, "").replace(/_\d{4}-\d{2}-\d{2}_export$/i, "").replace(/[-_]+/g, " ").trim()
    .replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 100) || "Imported group";
const message = (e: unknown) =>
  !e ? null : isApiError(e, "RATE_LIMITED") ? "Too many tries. Wait a bit and try again." : isApiError(e) ? e.message : "Couldn't reach the server. Try again.";
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export function ImportView() {
  const router = useRouter();
  const preview = usePreviewSplitwise();
  const run = useImportSplitwise();
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [groupName, setGroupName] = useState("");
  const [picks, setPicks] = useState<Pick[]>([]);
  const p = preview.data;

  const choose = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    setFile({ name: f.name, text });
    setGroupName(groupNameFromFile(f.name));
    run.reset();
    preview.mutate(text, { onSuccess: (r: ImportPreview) => setPicks(initialPicks(r)) });
  };
  const problem = p ? picksProblem(picks) : null;
  const submit = () =>
    file && run.mutate({ csv: file.text, groupName: groupName.trim(), people: toPeople(picks) }, {
      onSuccess: (r) => (toast(`Imported ${plural(r.expenses, "expense")} and ${plural(r.payments, "payment")}`), router.push(`/groups/${r.groupId}`)),
    });

  return (
    <div className="max-w-[720px] space-y-8">
      <PageHeader title="Import from Splitwise" />
      <section>
        <SectionLabel>1 · Get your file</SectionLabel>
        <Card className="p-5"><ImportGuide /></Card>
      </section>

      <section>
        <SectionLabel>2 · Upload it</SectionLabel>
        <label data-testid="import-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), choose(e.dataTransfer.files[0]))}
          className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-border-strong bg-surface px-6 py-8 text-center hover:bg-bg-subtle">
          <FileUp className="size-6 text-muted" />
          <span className="font-semibold">{file ? file.name : "Choose file"}</span>
          <span className="text-[13px] text-muted">{file ? "Choose a different file" : "or drop the .csv here"}</span>
          <input data-testid="import-file" type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => choose(e.target.files?.[0])} />
        </label>
        <FormError testId="import-error">{preview.isPending ? null : message(preview.error)}</FormError>
      </section>

      {p && (
        <section className="space-y-4">
          <SectionLabel>3 · Check and import</SectionLabel>
          {p.alreadyImported && (
            <p className="rounded-lg bg-warning-bg px-4 py-3 text-[14px]">
              You&apos;ve already imported this file. <Link href={`/groups/${p.alreadyImported}`} className="font-semibold underline">Open that group</Link>.
            </p>
          )}
          <Card className="space-y-2 p-5 text-[15px]">
            <p><b>{plural(p.expenses, "expense")}</b> and <b>{plural(p.payments, "payment")}</b>{p.dates && <> from {day(p.dates.from)} to {day(p.dates.to)}</>}.</p>
            {p.totals.map((t) => (
              <p key={t.currencyCode} className="text-muted">
                Splitwise totals ({t.currencyCode}): {p.people.map((x, i) => `${x.name} ${formatMoney(t.amounts[i]!, t.currencyCode, { signed: true })}`).join(" · ")}
              </p>
            ))}
            <p className={`flex items-center gap-2 font-semibold ${p.totalsMatch ? "text-owed" : "text-owe"}`}>
              {p.totalsMatch ? <CheckCircle2 className="size-4" /> : <TriangleAlert className="size-4" />}
              {p.totalsMatch ? "Balances will match Splitwise exactly." : "Some rows couldn't be read, so balances may differ from Splitwise."}
            </p>
            {p.skipped.length > 0 && <p className="text-[13px] text-muted">Skipped {p.skipped.length} row(s): {p.skipped.slice(0, 5).map((s) => `line ${s.line} (${s.reason})`).join(", ")}</p>}
          </Card>
          <Field label="Group name"><Input data-testid="import-group-name" value={groupName} maxLength={100} onChange={(e) => setGroupName(e.target.value)} /></Field>
          <div>
            <p className="mb-2 text-[13px] font-semibold text-muted">Who is everyone?</p>
            <ImportPeople preview={p} picks={picks} onChange={setPicks} />
          </div>
          <FormError testId="import-submit-error">{problem ?? message(run.error)}</FormError>
          <Button size="lg" data-testid="import-submit" className="w-full" arrow loading={run.isPending}
            disabled={!!problem || !groupName.trim() || !!p.alreadyImported} onClick={submit}>
            Import {p.expenses + p.payments} items as a new group
          </Button>
        </section>
      )}
    </div>
  );
}

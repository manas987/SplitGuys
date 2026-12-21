"use client";
// Every expense across groups; group chips narrow it down, rows name their group. Search (?q=) runs on the server.
import { useGroups } from "@repo/api-client/react";
import { Plus, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { withoutParam } from "../lib/useQueryParam";
import { EmptyState } from "../components/EmptyState";
import { ExpenseList } from "../components/ExpenseList";
import { PageHeader } from "../components/PageHeader";
import { Button } from "../components/ui/button";
import { Chip } from "../components/ui/segmented";
import { useQueryParams } from "../lib/useQueryParam";

export function AllExpensesView() {
  const { set } = useQueryParams();
  const groups = useGroups().data ?? [];
  const [groupId, setGroupId] = useState<string | null>(null);
  const [term, setTerm] = useState(useSearchParams().get("q") ?? "");
  const [q, setQ] = useState(term.trim());
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(term.trim());
      // replaceState: typing shouldn't stack history entries; the URL keeps the search across refresh.
      const u = new URL(withoutParam(window.location.href, "q"), window.location.origin);
      if (term.trim()) u.searchParams.set("q", term.trim());
      window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    }, 300);
    return () => clearTimeout(t);
  }, [term]);
  return (
    <>
      <PageHeader title="All expenses" actions={<Button onClick={() => set({ add: "1" })}><Plus className="size-4" /> Add expense</Button>} />
      <label className="mb-5 flex h-11 max-w-md items-center gap-2 rounded-full border border-border bg-surface px-4 focus-within:ring-2 focus-within:ring-accent">
        <Search className="size-4 text-muted" />
        <input data-testid="expense-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search expenses" aria-label="Search expenses" maxLength={100}
          className="flex-1 bg-transparent outline-none placeholder:text-muted" />
      </label>
      {groups.length > 1 && (
        <div className="no-scrollbar -mx-5 mb-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
          <Chip active={!groupId} onClick={() => setGroupId(null)}>All groups</Chip>
          {groups.map((g) => <Chip key={g.id} active={groupId === g.id} onClick={() => setGroupId(g.id)}>{g.name}</Chip>)}
        </div>
      )}
      <ExpenseList key={(groupId ?? "all") + q} filter={groupId || q ? { ...(groupId ? { groupId } : {}), ...(q ? { q } : {}) } : undefined} showGroup={!groupId}
        empty={q ? <EmptyState title="No matches" body={`No expenses match “${q}”.`} /> : undefined} />
    </>
  );
}

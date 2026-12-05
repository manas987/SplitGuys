"use client";
// Every expense across groups; group chips narrow it down, rows name their group.
import { useGroups } from "@repo/api-client/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { ExpenseList } from "../components/ExpenseList";
import { PageHeader } from "../components/PageHeader";
import { Button } from "../components/ui/button";
import { Chip } from "../components/ui/segmented";
import { useQueryParams } from "../lib/useQueryParam";

export function AllExpensesView() {
  const { set } = useQueryParams();
  const groups = useGroups().data ?? [];
  const [groupId, setGroupId] = useState<string | null>(null);
  return (
    <>
      <PageHeader title="All expenses" actions={<Button onClick={() => set({ add: "1" })}><Plus className="size-4" /> Add expense</Button>} />
      {groups.length > 1 && (
        <div className="no-scrollbar -mx-5 mb-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
          <Chip active={!groupId} onClick={() => setGroupId(null)}>All groups</Chip>
          {groups.map((g) => <Chip key={g.id} active={groupId === g.id} onClick={() => setGroupId(g.id)}>{g.name}</Chip>)}
        </div>
      )}
      <ExpenseList key={groupId ?? "all"} filter={groupId ? { groupId } : undefined} showGroup={!groupId} />
    </>
  );
}

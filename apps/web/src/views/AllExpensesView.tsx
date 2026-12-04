"use client";
import { Plus } from "lucide-react";
import { ExpenseList } from "../components/ExpenseList";
import { PageHeader } from "../components/PageHeader";
import { Button } from "../components/ui/button";
import { useQueryParams } from "../lib/useQueryParam";

export function AllExpensesView() {
  const { set } = useQueryParams();
  return (
    <>
      <PageHeader title="All expenses" actions={<Button onClick={() => set({ add: "1" })}><Plus className="size-4" /> Add expense</Button>} />
      <ExpenseList />
    </>
  );
}

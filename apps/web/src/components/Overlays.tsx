"use client";
// Renders whichever URL-addressable overlay the query string asks for (spec §6).
import { useEffect } from "react";
import { closeOverlay, useQueryParams } from "../lib/useQueryParam";
import { AddExpenseModal } from "./AddExpenseModal";
import { ExpenseDrawer } from "./ExpenseDrawer";
import { SettleUpModal } from "./SettleUpModal";

export function Overlays() {
  const { params, set } = useQueryParams();
  const close = () => set(closeOverlay);
  const get = (k: string) => params.get(k);

  // Keyboard: N opens a new expense (outside inputs).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key.toLowerCase() !== "n" || e.metaKey || e.ctrlKey || e.altKey || t.closest("input,textarea,select,[contenteditable]")) return;
      if (!document.querySelector("[role=dialog]")) set({ add: "1" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [set]);

  if (get("edit")) return <AddExpenseModal key={`edit-${get("edit")}`} editId={get("edit")} onClose={() => set({ edit: null, expense: get("edit") })} />;
  if (get("add")) return <AddExpenseModal key="add" groupId={get("groupId")} friendId={get("friendId")} onClose={close} />;
  if (get("expense")) return <ExpenseDrawer key={get("expense")} expenseId={get("expense")!} onClose={close} onEdit={(id) => set({ expense: null, edit: id })} />;
  if (get("settle")) {
    const [from, to, currency, amount] = ["from", "to", "currency", "amount"].map(get);
    const preset = from && to && currency && amount ? { from, to, currency, amount } : null;
    return <SettleUpModal groupId={get("groupId")} friendId={get("friendId")} preset={preset} onClose={close} />;
  }
  return null;
}

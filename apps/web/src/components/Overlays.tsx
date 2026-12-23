"use client";
// Renders whichever URL-addressable overlay the query string asks for (spec §6).
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { closeOverlay, useQueryParams } from "../lib/useQueryParam";
import { AddExpenseModal } from "./AddExpenseModal";
import { ExpenseDrawer } from "./ExpenseDrawer";
import { SettleUpModal } from "./SettleUpModal";

/** New expense, in the group or with the friend whose page this is. */
const addFor = (pathname: string) => ({
  add: "1",
  groupId: /^\/groups\/([^/]+)$/.exec(pathname)?.[1],
  friendId: /^\/friends\/([^/]+)$/.exec(pathname)?.[1],
});
export function useOpenAdd() {
  const pathname = usePathname();
  const { set } = useQueryParams(); // native history push: opens offline, and Back closes it
  return () => set(addFor(pathname));
}

export function Overlays() {
  const { params, set } = useQueryParams();
  const pathname = usePathname();
  const close = () => set(closeOverlay);
  const get = (k: string) => params.get(k);

  // Keyboard: N opens a new expense (outside inputs).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // Not while a select is open or focused ("n" jumps to NOK there), and on a group/friend page it's for them (hunt #25).
      if (e.key?.toLowerCase() !== "n" || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || e.repeat
        || t.closest("input,textarea,select,[contenteditable],[role=listbox],[role=combobox],[role=option]")) return;
      if (!document.querySelector("[role=dialog],[role=listbox]")) set(addFor(pathname));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [set, pathname]);

  if (get("edit")) return <AddExpenseModal key={`edit-${get("edit")}`} editId={get("edit")} onClose={() => set({ edit: null, expense: get("edit") })} />;
  if (get("add")) return <AddExpenseModal key="add" groupId={get("groupId")} friendId={get("friendId")} onClose={close} />;
  if (get("expense")) return <ExpenseDrawer key={get("expense")} expenseId={get("expense")!} onClose={close} onEdit={(id) => set({ expense: null, edit: id })} />;
  if (get("settle")) {
    const [from, to, currency] = ["from", "to", "currency"].map(get);
    const preset = from && to && currency ? { from, to, currency } : null;
    return <SettleUpModal groupId={get("groupId")} friendId={get("friendId")} preset={preset} onClose={close} />;
  }
  return null;
}

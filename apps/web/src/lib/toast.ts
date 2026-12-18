// Tiny toast store: ink pills, auto-dismiss, optional Undo.
// Module-level so mutation handlers anywhere can call toast() without a context.
// Stacking rule (core pushToast): a new toast replaces plain ones, never an Undo toast (Undo stays 8 s).
import { pushToast, toastMs } from "@repo/core";
export type Toast = { id: number; message: string; action?: { label: string; run: () => void } };
type Options = { duration?: number; action?: { label: string; run: () => void } };

export { TOAST_MS, UNDO_MS } from "@repo/core";

let current: Toast[] = [];
const timers = new Map<number, ReturnType<typeof setTimeout>>();
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const getToasts = () => current;
export function subscribeToasts(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

function drop(ids: number[]) {
  for (const id of ids) {
    clearTimeout(timers.get(id));
    timers.delete(id);
  }
  current = current.filter((t) => !ids.includes(t.id));
}

/** Dismisses one toast, or all of them. */
export function dismissToast(id?: number) {
  drop(id === undefined ? current.map((t) => t.id) : [id]);
  emit();
}

export function toast(message: string, { duration, action }: Options = {}) {
  const t: Toast = { id: ++seq, message };
  if (action) t.action = { label: action.label, run: () => (dismissToast(t.id), action.run()) };
  const next = pushToast(current, t);
  drop(current.filter((x) => !next.includes(x)).map((x) => x.id));
  current = next;
  timers.set(t.id, setTimeout(() => dismissToast(t.id), duration ?? toastMs(t)));
  emit();
}

/** "X deleted · Undo": the reverse mutation runs from the toast. */
export const toastUndo = (message: string, undo: () => void) => toast(message, { action: { label: "Undo", run: undo } });

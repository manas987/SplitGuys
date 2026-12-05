// Tiny toast store (design-system "Toasts"): one ink pill at a time, auto-dismiss, optional Undo.
// Module-level so mutation handlers anywhere can call toast() without a context.
export type Toast = { id: number; message: string; action?: { label: string; run: () => void } };
type Options = { duration?: number; action?: { label: string; run: () => void } };

let current: Toast[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const getToasts = () => current;
export function subscribeToasts(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

export function dismissToast() {
  clearTimeout(timer);
  current = [];
  emit();
}

export function toast(message: string, { duration = 4000, action }: Options = {}) {
  clearTimeout(timer);
  const t: Toast = { id: ++seq, message };
  if (action) t.action = { label: action.label, run: () => (dismissToast(), action.run()) };
  current = [t];
  timer = setTimeout(dismissToast, duration);
  emit();
}

/** "X deleted · Undo": the reverse mutation runs from the toast. */
export const toastUndo = (message: string, undo: () => void) => toast(message, { action: { label: "Undo", run: undo } });

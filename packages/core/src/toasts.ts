// Toast stacking rule for both apps: a new toast replaces plain ones, never an Undo toast
// (Undo stays 8 s so it isn't missed). At most 3 on screen.
export const TOAST_MS = 4000;
export const UNDO_MS = 8000;

export const pushToast = <T extends { action?: unknown }>(list: T[], t: T, max = 3): T[] =>
  [...list.filter((x) => x.action), t].slice(-max);

export const toastMs = (t: { action?: unknown }) => (t.action ? UNDO_MS : TOAST_MS);

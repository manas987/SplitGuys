"use client";
// Renders the toast store as ink pills (stacked, newest at the bottom) above the mobile nav (bottom-24) / bottom center on desktop.
import { useSyncExternalStore } from "react";
import { getToasts, subscribeToasts } from "../lib/toast";

const none: ReturnType<typeof getToasts> = [];

export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, () => none);
  return (
    <div data-toaster aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6">
      {toasts.map((t) => (
        <div key={t.id} data-testid="toast" role="status" className="pointer-events-auto flex min-h-11 items-center gap-4 rounded-full bg-ink py-2 pl-5 pr-2 text-[14px] font-medium text-on-ink shadow-3 animate-in fade-in-0 slide-in-from-bottom-2">
          <span>{t.message}</span>
          {t.action ? (
            <button onClick={t.action.run} className="hit rounded-full px-3 py-1.5 font-semibold text-[color-mix(in_srgb,var(--accent)_55%,var(--on-ink))] hover:bg-white/10">{t.action.label}</button>
          ) : <span className="w-3" />}
        </div>
      ))}
    </div>
  );
}

"use client";
// Calendar popover replacing <input type="date">: month grid, today ring, quick Today/Yesterday.
// ponytail: hand-rolled grid (lib/format monthGrid) + Radix Popover, no date-picker dependency.
import { Popover as P } from "radix-ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { monthGrid, todayIso } from "../../lib/format";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const pad = (n: number) => String(n).padStart(2, "0");

type Props = { value: string; onChange: (iso: string) => void; children: ReactNode; className?: string; "aria-label"?: string; "data-testid"?: string };

export function DatePicker({ value, onChange, children, className, ...aria }: Props) {
  const [open, setOpen] = useState(false);
  const [y0, m0] = value.split("-").map(Number);
  const [view, setView] = useState({ y: y0!, m: m0! - 1 });
  const today = todayIso();
  const yesterday = todayIso(new Date(Date.now() - 86_400_000));
  const shift = (n: number) => setView(({ y, m }) => ({ y: y + Math.floor((m + n) / 12), m: (m + n + 12) % 12 }));
  const pick = (iso: string) => { onChange(iso); setOpen(false); };
  const title = new Date(view.y, view.m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });

  return (
    <P.Root open={open} onOpenChange={(o) => { setOpen(o); if (o) setView({ y: y0!, m: m0! - 1 }); }}>
      <P.Trigger {...aria} className={className}>{children}</P.Trigger>
      <P.Portal>
        <P.Content sideOffset={8} collisionPadding={12} align="start"
          className="z-[60] w-[296px] rounded-xl border border-border bg-surface-raised p-3 text-text shadow-3 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95">
          <div className="flex items-center justify-between pb-2 pl-2">
            <span className="font-display text-[15px] font-semibold" aria-live="polite">{title}</span>
            <span className="flex gap-1">
              <button type="button" aria-label="Previous month" onClick={() => shift(-1)} className="inline-flex size-8 items-center justify-center rounded-full text-muted transition hover:bg-bg-subtle hover:text-text"><ChevronLeft className="size-4" /></button>
              <button type="button" aria-label="Next month" onClick={() => shift(1)} className="inline-flex size-8 items-center justify-center rounded-full text-muted transition hover:bg-bg-subtle hover:text-text"><ChevronRight className="size-4" /></button>
            </span>
          </div>
          <div className="grid grid-cols-7 text-center">
            {WEEK.map((d, i) => <span key={i} className="micro py-1.5 text-faint">{d}</span>)}
            {monthGrid(view.y, view.m).flat().map((d, i) => {
              if (!d) return <span key={i} />;
              const iso = `${view.y}-${pad(view.m + 1)}-${pad(d)}`;
              const sel = iso === value;
              return (
                <button key={i} type="button" data-testid={`day-${iso}`} aria-label={iso} aria-pressed={sel} onClick={() => pick(iso)}
                  className={cn("mx-auto inline-flex size-9 items-center justify-center rounded-full text-[14px] tabular-nums transition",
                    sel ? "bg-ink font-semibold text-on-ink" : "hover:bg-bg-subtle",
                    !sel && iso === today && "font-semibold text-accent ring-1 ring-inset ring-accent/40")}>
                  {d}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex gap-2 border-t border-border pt-3">
            {[["Today", today], ["Yesterday", yesterday]].map(([label, iso]) => (
              <button key={label} type="button" onClick={() => pick(iso!)}
                className={cn("h-8 flex-1 rounded-full border text-[13px] font-semibold transition", value === iso ? "border-ink bg-ink text-on-ink" : "border-border hover:border-border-strong hover:bg-bg-subtle")}>
                {label}
              </button>
            ))}
          </div>
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}

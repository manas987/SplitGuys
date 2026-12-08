import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export function PageHeader({ title, eyebrow, actions, children, className, titleTestId }: {
  title: ReactNode; eyebrow?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; titleTestId?: string;
}) {
  return (
    <header className={cn("mb-8 flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-[13px] text-muted">{eyebrow}</div>}
        <h1 data-testid={titleTestId} className="truncate font-display text-[34px] leading-[40px] tracking-[-0.01em] md:text-[40px] md:leading-[44px]">{title}</h1>
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-lg border border-border bg-surface", className)}>{children}</section>;
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn("micro mb-2 px-1 text-muted", className)}>{children}</h2>;
}

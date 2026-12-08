import type { ReactNode } from "react";
import { cn } from "../lib/cn";

type Props = { title: string; body?: string; action?: ReactNode; className?: string };

export function EmptyState({ title, body, action, className }: Props) {
  return (
    <div data-testid="empty-state" className={cn("flex flex-col items-center rounded-lg border border-dashed border-border-strong px-6 py-12 text-center", className)}>
      <h2 className="font-display text-[28px] leading-[34px] tracking-[-0.01em]">{title}</h2>
      {body && <p className="mt-2 max-w-sm text-muted">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

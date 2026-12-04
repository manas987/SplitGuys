import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Landscape } from "./Landscape";

type Props = { title: string; body?: string; action?: ReactNode; variant?: "dunes" | "meadow"; className?: string };

export function EmptyState({ title, body, action, variant = "dunes", className }: Props) {
  return (
    <div data-testid="empty-state" className={cn("flex flex-col items-center px-6 py-10 text-center", className)}>
      <Landscape variant={variant} className="mb-6 h-40 w-full max-w-[420px] rounded-lg" />
      <h2 className="font-serif text-[28px] leading-[34px] tracking-[-0.01em]">{title}</h2>
      {body && <p className="mt-2 max-w-sm text-muted">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

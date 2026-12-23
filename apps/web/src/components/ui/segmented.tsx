// Segmented control: a pill track with a surface thumb marking the selected option. A radio group (it picks a value; it doesn't switch panels).
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

type Props<T extends string> = {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  testIdPrefix?: string;
  className?: string;
  "aria-label"?: string;
};

export function Segmented<T extends string>({ value, options, onChange, testIdPrefix, className, "aria-label": label }: Props<T>) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-full bg-bg-subtle p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          aria-label={o.title}
          title={o.title}
          data-testid={testIdPrefix ? `${testIdPrefix}-${o.value}` : undefined}
          onClick={() => onChange(o.value)}
          className={cn(
            "hit h-8 flex-1 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold text-muted transition duration-150",
            o.value === value && "bg-surface text-text shadow-1",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ active, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "hit inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition duration-150",
        active ? "border-ink bg-ink text-on-ink" : "border-border bg-surface text-text hover:bg-bg-subtle",
        className,
      )}
      {...p}
    />
  );
}

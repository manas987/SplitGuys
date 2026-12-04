// Pill track with a surface thumb (Kurage "Auto | Fast | Think").
import { cn } from "../../lib/cn";

type Props<T extends string> = {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  testIdPrefix?: string;
  className?: string;
};

export function Segmented<T extends string>({ value, options, onChange, testIdPrefix, className }: Props<T>) {
  return (
    <div role="tablist" className={cn("inline-flex rounded-full bg-bg-subtle p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          data-testid={testIdPrefix ? `${testIdPrefix}-${o.value}` : undefined}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-8 flex-1 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold text-muted transition duration-150",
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
        "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition duration-150",
        active ? "border-ink bg-ink text-on-ink" : "border-border bg-surface text-text hover:bg-bg-subtle",
        className,
      )}
      {...p}
    />
  );
}

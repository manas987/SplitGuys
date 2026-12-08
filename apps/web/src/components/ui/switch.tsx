import { cn } from "../../lib/cn";

type Props = { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; "data-testid"?: string };

export function Switch({ checked, onChange, label, disabled, ...rest }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      data-testid={rest["data-testid"]}
      className={cn("relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition duration-150 disabled:opacity-60", checked ? "bg-ink" : "bg-border-strong")}
    >
      <span className={cn("inline-block size-6 rounded-full bg-surface shadow-1 transition duration-150 ease-soft", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
    </button>
  );
}

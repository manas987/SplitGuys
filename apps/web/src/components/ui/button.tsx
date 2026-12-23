import { cva, type VariantProps } from "class-variance-authority";
import { ArrowRight, LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export const buttonStyles = cva(
  "hit inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition duration-150 ease-soft active:scale-[.97] disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        primary: "bg-ink text-on-ink hover:opacity-90",
        secondary: "border border-border-strong bg-surface text-text hover:bg-bg-subtle",
        ghost: "text-text hover:bg-bg-subtle",
        danger: "text-danger hover:bg-bg-subtle",
        "danger-solid": "bg-danger text-on-ink hover:opacity-90", // on-ink: white on light red, near-black on dark-mode red (AA, hunt #97)
      },
      size: { md: "h-10 px-5 text-[15px]", sm: "h-8 px-3.5 text-[13px]", lg: "h-12 px-6 text-[15px]", icon: "size-10 border border-border bg-surface" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type Props = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonStyles> & { loading?: boolean; arrow?: boolean };

/** Pill button. `arrow` adds the trailing circle-arrow used for flow-forward CTAs. */
export function Button({ variant, size, loading, arrow, className, children, disabled, type = "button", ...rest }: Props) {
  return (
    <button type={type} className={cn(buttonStyles({ variant, size }), arrow && "pr-1.5", className)} disabled={disabled || loading} {...rest}>
      {loading ? <LoaderCircle className="size-4 animate-spin" /> : children}
      {arrow && (
        <span className="ml-1 inline-flex size-7 items-center justify-center rounded-full bg-on-ink text-ink">
          <ArrowRight className="size-4" />
        </span>
      )}
    </button>
  );
}

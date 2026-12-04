import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export const inputStyles =
  "h-12 w-full rounded-md bg-bg-subtle px-4 text-[15px] text-text outline-none transition placeholder:text-faint focus:bg-surface focus:ring-2 focus:ring-accent";

export function Field({ label, error, children, className }: { label: string; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[13px] text-muted">{label}</span>
      {children}
      {error && <span className="mt-1 block text-[13px] text-danger">{error}</span>}
    </label>
  );
}

export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={cn(inputStyles, className)} {...p} />;
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select className={cn(inputStyles, "appearance-none pr-10", className)} {...p} />
);
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea className={cn(inputStyles, "h-auto min-h-24 py-3", className)} {...p} />
);

export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-md bg-owe-bg px-4 py-2.5 text-[13px] text-danger">{children}</p>;
}

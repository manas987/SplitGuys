"use client";
// Radix select in the app's own look: same props as a native <select> (value, onChange(e.target.value),
// <option>/<optgroup> children), so every caller swapped over without changes.
import { Select as S } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { cn } from "../../lib/cn";

const inputStyles = "h-12 w-full rounded-md bg-bg-subtle px-4 text-[15px] text-text outline-none transition data-[placeholder]:text-muted focus:bg-surface focus:ring-2 focus:ring-accent";
const pillStyles = "h-9 rounded-full border border-border bg-surface px-3.5 text-[13px] font-semibold text-text outline-none transition hover:border-border-strong focus:ring-2 focus:ring-accent";

// Radix forbids "" as an item value; "No group" etc. use it, so it travels as this.
const NONE = "__none__";
const enc = (v: unknown) => (v === "" || v == null ? NONE : String(v));

type Opt = { value: string; label: ReactNode; disabled?: boolean };
type Group = { label?: string; options: Opt[] };
type OptionProps = { value?: unknown; children?: ReactNode; disabled?: boolean; label?: string };

function parse(children: ReactNode): Group[] {
  const groups: Group[] = [{ options: [] }];
  const walk = (nodes: ReactNode) => Children.forEach(nodes, (n) => {
    if (!isValidElement(n)) return;
    const el = n as ReactElement<OptionProps>;
    if (el.type === "optgroup") { groups.push({ label: el.props.label, options: [] }); walk(el.props.children); groups.push({ options: [] }); }
    else if (el.type === "option") groups.at(-1)!.options.push({ value: enc(el.props.value ?? el.props.children), label: el.props.children, disabled: el.props.disabled });
    else walk((el.props as { children?: ReactNode }).children);
  });
  walk(children);
  return groups.filter((g) => g.options.length);
}

type Props = {
  value?: string | number;
  onChange?: (e: { target: { value: string } }) => void;
  children: ReactNode;
  pill?: boolean;
  /** Replaces the default trigger look entirely (e.g. the category tile). */
  trigger?: ReactNode;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
  "data-testid"?: string;
};

export function Select({ value, onChange, children, pill, trigger, className, disabled, ...aria }: Props) {
  const groups = parse(children);
  return (
    <S.Root value={enc(value)} disabled={disabled} onValueChange={(v) => onChange?.({ target: { value: v === NONE ? "" : v } })}>
      <S.Trigger {...aria} className={trigger ? className : cn(pill ? pillStyles : inputStyles, "inline-flex cursor-pointer items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60", !pill && "w-full", className)}>
        {trigger ?? <>
          <span className="truncate"><S.Value /></span>
          <S.Icon><ChevronDown aria-hidden className="size-4 shrink-0 text-muted transition-transform duration-200 [[data-state=open]_&]:rotate-180" /></S.Icon>
        </>}
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={6} collisionPadding={12}
          className="z-[60] max-h-[min(var(--radix-select-content-available-height),340px)] min-w-[max(var(--radix-select-trigger-width),180px)] overflow-hidden rounded-lg border border-border bg-surface-raised text-text shadow-3 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1">
          <S.ScrollUpButton className="flex h-6 items-center justify-center text-muted"><ChevronDown className="size-4 rotate-180" /></S.ScrollUpButton>
          <S.Viewport className="p-1.5">
            {groups.map((g, i) => (
              <S.Group key={i}>
                {g.label && <S.Label className="micro px-3 pb-1 pt-2.5 text-muted">{g.label}</S.Label>}
                {g.options.map((o) => (
                  <S.Item key={o.value} value={o.value} data-value={o.value} disabled={o.disabled}
                    className="relative flex h-9 cursor-pointer select-none items-center rounded-md pl-3 pr-9 text-[14px] font-medium outline-none transition-colors data-[disabled]:pointer-events-none data-[highlighted]:bg-bg-subtle data-[state=checked]:font-semibold data-[disabled]:opacity-50">
                    <S.ItemText>{o.label}</S.ItemText>
                    <S.ItemIndicator className="absolute right-3 inline-flex"><Check className="size-4 text-accent" strokeWidth={2.5} /></S.ItemIndicator>
                  </S.Item>
                ))}
              </S.Group>
            ))}
          </S.Viewport>
          <S.ScrollDownButton className="flex h-6 items-center justify-center text-muted"><ChevronDown className="size-4" /></S.ScrollDownButton>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}

"use client";
// Radix dialog styled as a centered modal or a right drawer.
// Below sm the modal is a bottom sheet: grabber, swipe down on the header to close, header gains a divider on scroll.
import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { cn } from "../../lib/cn";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  kind?: "modal" | "drawer";
  width?: 400 | 560 | 640;
  testId?: string;
  /** Title stays for screen readers but isn't shown (the body renders its own heading). */
  hideTitle?: boolean;
};

const W = { 400: "sm:max-w-[400px]", 560: "sm:max-w-[560px]", 640: "sm:max-w-[640px]" };

function useSwipeDown(onClose: () => void) {
  const start = useRef<number | null>(null);
  const [dy, setDy] = useState(0);
  return {
    dy,
    handlers: {
      onPointerDown: (e: PointerEvent) => {
        if (e.pointerType !== "mouse") start.current = e.clientY;
      },
      onPointerMove: (e: PointerEvent) => start.current !== null && setDy(Math.max(0, e.clientY - start.current)),
      onPointerUp: () => {
        if (dy > 80) onClose();
        start.current = null;
        setDy(0);
      },
      onPointerCancel: () => ((start.current = null), setDy(0)),
    },
  };
}

export function Dialog({ open, onClose, title, description, children, kind = "modal", width = 560, testId, hideTitle }: Props) {
  const [scrolled, setScrolled] = useState(false);
  const swipe = useSwipeDown(onClose);
  const sheet = kind === "modal";
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-[rgba(12,12,11,.4)] backdrop-blur-[4px] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <D.Content
          data-testid={testId}
          tabIndex={-1}
          // A click on a toast (its Undo) isn't a click outside the dialog (hunt #97).
          onInteractOutside={(e) => { if ((e.target as Element | null)?.closest?.("[data-toaster]")) e.preventDefault(); }}
          onOpenAutoFocus={(e) => {
            // Focus the panel itself unless a field asked for autofocus (avoids a ring on the close button).
            const auto = (e.currentTarget as HTMLElement).querySelector<HTMLElement>("[autofocus],[data-autofocus]");
            e.preventDefault();
            (auto ?? (e.currentTarget as HTMLElement)).focus();
          }}
          style={swipe.dy ? { transform: `translateY(${swipe.dy}px)` } : undefined}
          className={cn(
            "fixed z-50 flex flex-col overflow-hidden bg-surface text-text shadow-3 outline-none duration-200",
            sheet
              ? cn("inset-x-0 bottom-0 max-h-[92dvh] rounded-t-xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl", W[width], "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-4")
              : "inset-y-0 right-0 w-full max-w-[480px] border-l border-border data-[state=open]:animate-in data-[state=open]:slide-in-from-right",
          )}
        >
          <div {...(sheet ? swipe.handlers : {})} className={cn("glass relative z-10 touch-none border-b transition-colors", scrolled ? "border-border" : "border-transparent")}>
            {sheet && <div aria-hidden className="mx-auto mt-2 h-1 w-9 rounded-full bg-border-strong sm:hidden" />}
            <div className="flex items-center justify-between gap-4 px-6 pb-2 pt-3 sm:pt-5">
              <D.Title className={cn("min-w-0 truncate text-[20px] font-semibold leading-[26px] tracking-[-0.01em]", hideTitle && "sr-only")}>{title}</D.Title>
              <D.Close aria-label="Close" className="-mr-2 ml-auto inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-bg-subtle">
                <X className="size-5" />
              </D.Close>
            </div>
          </div>
          {description ? <D.Description className="px-6 text-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          <div className="min-h-0 flex-1 overflow-y-auto" onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}>{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

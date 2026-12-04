// Radix dialog styled as a centered modal or a right drawer (design-system "Modals / sheets").
import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";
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
  hideTitle?: boolean;
};

const W = { 400: "sm:max-w-[400px]", 560: "sm:max-w-[560px]", 640: "sm:max-w-[640px]" };

export function Dialog({ open, onClose, title, description, children, kind = "modal", width = 560, testId, hideTitle }: Props) {
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-[rgba(12,12,11,.4)] backdrop-blur-[4px] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <D.Content
          data-testid={testId}
          tabIndex={-1}
          onOpenAutoFocus={(e) => {
            // Focus the panel itself unless a field asked for autofocus (avoids a ring on the close button).
            const auto = (e.currentTarget as HTMLElement).querySelector<HTMLElement>("[autofocus],[data-autofocus]");
            e.preventDefault();
            (auto ?? (e.currentTarget as HTMLElement)).focus();
          }}
          className={cn(
            "fixed z-50 flex flex-col bg-surface text-text shadow-3 outline-none duration-200",
            kind === "modal"
              ? cn("inset-x-0 bottom-0 max-h-[92dvh] rounded-t-xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl", W[width], "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-4")
              : "inset-y-0 right-0 w-full max-w-[480px] border-l border-border data-[state=open]:animate-in data-[state=open]:slide-in-from-right",
          )}
        >
          <div className={cn("flex items-center justify-between gap-4 px-6 pb-2 pt-5", hideTitle && "sr-only")}>
            <D.Title className="text-[20px] font-semibold leading-[26px] tracking-[-0.01em]">{title}</D.Title>
            <D.Close aria-label="Close" className="inline-flex size-9 items-center justify-center rounded-full text-muted hover:bg-bg-subtle">
              <X className="size-5" />
            </D.Close>
          </div>
          {description ? <D.Description className="px-6 text-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

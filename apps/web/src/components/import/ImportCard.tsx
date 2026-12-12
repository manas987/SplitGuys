"use client";
// Onboarding: shown on a new user's empty dashboard. Explains the import and links to /import.
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "../../lib/cn";
import { buttonStyles } from "../ui/button";
import { ImportGuide } from "./ImportGuide";

export function ImportCard({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <section data-testid="import-card" className={cn("rounded-xl border border-border bg-surface p-6", className)}>
      <p className="micro text-muted">Welcome to SplitGuys</p>
      <h2 className="mt-1 font-display text-[28px] leading-[34px] tracking-[-0.02em]">Coming from Splitwise?</h2>
      <p className="mt-2 max-w-lg text-muted">
        Bring your groups over with their full history. Balances arrive exactly as Splitwise shows them, and your friends are invited by email.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Link href="/import" data-testid="import-card-start" className={buttonStyles({})}>Import from Splitwise</Link>
        <button type="button" onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-[14px] font-semibold text-muted hover:text-text">
          How it works <ChevronDown className={cn("size-4 transition", open && "rotate-180")} />
        </button>
      </div>
      {open && <ImportGuide className="mt-5 border-t border-border pt-5" />}
    </section>
  );
}

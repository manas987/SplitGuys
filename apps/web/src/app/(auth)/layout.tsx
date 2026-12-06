import Link from "next/link";
import type { ReactNode } from "react";
import { Landscape } from "../../components/Landscape";
import { Logo } from "../../components/Logo";

// Split screen ≥lg: landscape + serif headline left, form right. Below lg: a landscape band on top (design-system "Auth").
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-bg-subtle p-10 lg:flex">
        <Logo />
        <div className="relative z-10 mb-[38vh] max-w-md">
          <h1 className="font-serif text-[56px] leading-[60px] tracking-[-0.01em]">
            Split it, <em className="italic">calmly.</em>
          </h1>
          <p className="mt-4 text-[17px] leading-[26px] text-muted">Shared trips, flats and dinners — kept in one quiet ledger, settled when you&apos;re ready.</p>
        </div>
        <Landscape className="absolute inset-x-0 bottom-0 h-[44%] w-full" />
      </aside>
      <main className="flex flex-col lg:justify-center">
        <div className="relative h-[180px] shrink-0 overflow-hidden bg-bg-subtle lg:hidden">
          <Logo className="absolute left-5 top-5 z-10" />
          <Landscape className="absolute inset-x-0 bottom-0 h-full w-full" />
        </div>
        <div className="mx-auto w-full max-w-[400px] px-5 py-10 lg:py-12">
          {children}
          <p className="mt-8 text-center text-[13px] text-muted">
            <Link href="/download" className="underline-offset-4 hover:text-text hover:underline">Get the app</Link>
            <span aria-hidden className="mx-2">·</span>
            <Link href="/privacy" className="underline-offset-4 hover:text-text hover:underline">Privacy</Link>
          </p>
        </div>
      </main>
    </div>
  );
}

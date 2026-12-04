import type { ReactNode } from "react";
import { Landscape } from "../../components/Landscape";
import { Logo } from "../../components/Logo";

// Split screen: halftone landscape + serif headline left, form card right (design-system "Auth").
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden flex-col overflow-hidden bg-bg-subtle p-10 lg:flex">
        <Logo />
        <div className="relative z-10 mt-[12vh] max-w-md">
          <h1 className="font-serif text-[56px] leading-[60px] tracking-[-0.01em]">
            Split it, <em className="italic">calmly.</em>
          </h1>
          <p className="mt-4 text-[17px] leading-[26px] text-muted">Shared trips, flats and dinners — kept in one quiet ledger, settled when you&apos;re ready.</p>
        </div>
        <Landscape className="absolute inset-x-0 bottom-0 h-[48%] w-full" />
      </aside>
      <main className="flex flex-col items-center justify-center px-5 py-12">
        <Logo className="mb-10 lg:hidden" />
        <div className="w-full max-w-[400px]">{children}</div>
      </main>
    </div>
  );
}

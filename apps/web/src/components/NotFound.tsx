import Link from "next/link";
import { Landscape } from "./Landscape";

export function NotFound() {
  return (
    <div data-testid="not-found" className="mx-auto flex max-w-lg flex-col items-center px-6 py-16 text-center">
      <Landscape className="mb-8 h-44 w-full rounded-lg" />
      <p className="micro text-muted">404</p>
      <h1 className="mt-2 font-serif text-[40px] leading-[44px] tracking-[-0.01em]">Nothing out here.</h1>
      <p className="mt-3 text-muted">This page doesn&apos;t exist, or you don&apos;t have access to it.</p>
      <Link href="/dashboard" className="mt-6 inline-flex h-10 items-center rounded-full bg-ink px-5 font-semibold text-on-ink">Back to dashboard</Link>
    </div>
  );
}

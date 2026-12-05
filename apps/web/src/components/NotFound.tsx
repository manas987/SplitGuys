import Link from "next/link";
import { cn } from "../lib/cn";
import { Landscape } from "./Landscape";
import { Logo } from "./Logo";

/** `signedIn={false}` (public 404): logo on top and "Go home" instead of a dashboard link that would bounce to login. */
export function NotFound({ signedIn = true }: { signedIn?: boolean }) {
  return (
    <div className={cn("grid min-h-[70dvh] place-items-center px-6 py-10", !signedIn && "min-h-dvh")}>
      <div data-testid="not-found" className="flex w-full max-w-lg flex-col items-center text-center">
        {!signedIn && <Logo className="mb-10" />}
        <Landscape className="mb-8 h-44 w-full rounded-lg" />
        <p className="micro text-muted">404</p>
        <h1 className="mt-2 font-serif text-[40px] leading-[44px] tracking-[-0.01em]">Nothing out here.</h1>
        <p className="mt-3 text-muted">This page doesn&apos;t exist, or you don&apos;t have access to it.</p>
        <Link href={signedIn ? "/dashboard" : "/"} className="mt-6 inline-flex h-10 items-center rounded-full bg-ink px-5 font-semibold text-on-ink">
          {signedIn ? "Back to dashboard" : "Go home"}
        </Link>
      </div>
    </div>
  );
}

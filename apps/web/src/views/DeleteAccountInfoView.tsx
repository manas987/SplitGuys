// Public /delete-account (Google Play's account-deletion URL): how to delete, what goes, what stays.
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "../components/Logo";
import { buttonStyles } from "../components/ui/button";

const H = ({ children }: { children: ReactNode }) => <h2 className="mt-10 font-display text-[26px] leading-[32px]">{children}</h2>;

export function DeleteAccountInfoView() {
  return (
    <main className="min-h-dvh bg-bg px-5 py-10">
      <div className="mx-auto max-w-2xl">
        <Logo />
        <article className="mt-10 space-y-4 text-[15px] leading-[24px] [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
          <h1 className="font-display text-[44px] leading-[48px] tracking-[-0.01em]">Delete your SplitGuys account</h1>
          <p className="text-muted">You can delete your account yourself at any time, in the app or on the web.</p>

          <H>How</H>
          <ul>
            <li>In the Android app or on the web, sign in and go to Account → Delete account.</li>
            <li>Confirm with a code we email you. Deletion is immediate and can&apos;t be undone.</li>
            <li>You need to settle up with everyone first, so nobody is left with an open balance.</li>
          </ul>
          <Link href="/login?next=%2Faccount" className={buttonStyles({ variant: "danger-solid", className: "mt-2" })}>Sign in to delete</Link>

          <H>What&apos;s deleted</H>
          <ul>
            <li>Your name and email address, and any pending sign-in code.</li>
            <li>Your sessions, friend connections and group memberships.</li>
            <li>Rate-limit records with your email address. Those keyed only by IP address expire within 1 hour.</li>
          </ul>

          <H>What stays</H>
          <p>Expenses, payments, comments and receipts you shared with others are part of their ledgers too, so they stay, anonymized and shown as &ldquo;Deleted user&rdquo;.</p>

          <p className="pt-6 text-[13px] text-muted">
            Can&apos;t sign in? See the <Link href="/privacy" className="underline underline-offset-4 hover:text-text">privacy policy</Link> for how to contact us.
          </p>
        </article>
      </div>
    </main>
  );
}

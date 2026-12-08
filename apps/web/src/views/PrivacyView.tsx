// Public /privacy policy (also the Google Play privacy-policy URL). Plain and specific on purpose.
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "../components/Logo";

// TODO(owner): replace with a real inbox you read before publishing to Google Play.
const CONTACT = "privacy@example.com";
const UPDATED = "December 12, 2026";

const H = ({ children }: { children: ReactNode }) => <h2 className="mt-10 font-display text-[26px] leading-[32px]">{children}</h2>;

export function PrivacyView() {
  return (
    <main className="min-h-dvh bg-bg px-5 py-10">
      <div className="mx-auto max-w-2xl">
        <Logo />
        <article className="mt-10 space-y-4 text-[15px] leading-[24px] [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
          <h1 className="font-display text-[44px] leading-[48px] tracking-[-0.01em]">Privacy policy</h1>
          <p className="text-muted">Last updated {UPDATED}. Applies to the SplitGuys web app and Android app.</p>
          <p>SplitGuys is an open-source app for sharing expenses with friends. We collect only what we need to run it.</p>

          <H>What we collect</H>
          <ul>
            <li>Your name and email address.</li>
            <li>One-time sign-in codes we email you (we store only a hash; each expires after 10 minutes). We never ask for a password.</li>
            <li>What you and your friends add: groups, expenses, payments, comments and friend lists.</li>
            <li>Receipt photos you choose to upload.</li>
            <li>Session tokens that keep you signed in (we store only a hash; sessions expire after 30 days).</li>
            <li>Your IP address and the email you sign in with, kept in short-lived rate-limit records to stop code guessing and abuse: up to 1 hour, or 24 hours for a count of wrong codes entered for an email.</li>
          </ul>

          <H>Why</H>
          <p>Only to provide the service: show who owes what, keep your shared ledger in sync, and email you sign-in codes.</p>
          <p>No advertising, no third-party analytics or tracking, and we don&apos;t sell or share your data for marketing.</p>

          <H>Who else handles it</H>
          <p>We use a few service providers, only to run the app:</p>
          <ul>
            <li>Vercel: hosting.</li>
            <li>Neon: the database that stores your account and ledger.</li>
            <li>Vercel Blob: storage for receipt photos.</li>
            <li>Resend: sending sign-in code emails.</li>
          </ul>
          <p>People in your groups can see the expenses, comments and receipts in those groups, and your name and email.</p>

          <H>Camera and photos</H>
          <p>The Android app asks for camera or photo access only when you attach a receipt. Nothing is uploaded unless you pick or take a photo.</p>

          <H>How long we keep it</H>
          <p>We keep your data while your account exists. Sign-in codes expire after 10 minutes; rate-limit records after at most 1 hour (IP address, email), or 24 hours (wrong-code counts per email).</p>
          <p>You can delete your account yourself in the app or on the web: Account → Delete account (you&apos;ll need to be settled up first).
            Shared expense history stays in other people&apos;s ledgers, shown as &ldquo;Deleted user&rdquo;.{" "}
            <Link href="/delete-account" className="font-semibold underline underline-offset-4">How account deletion works</Link>.</p>
          <p>To ask what we hold about you, or for help deleting your data, email{" "}
            <a href={`mailto:${CONTACT}`} className="font-semibold underline underline-offset-4">{CONTACT}</a>. We&apos;ll respond within 30 days.</p>

          <H>Changes</H>
          <p>If this policy changes, we&apos;ll update this page and the date above.</p>

          <p className="pt-6 text-[13px] text-muted"><Link href="/" className="underline-offset-4 hover:text-text hover:underline">Back to SplitGuys</Link></p>
        </article>
      </div>
    </main>
  );
}

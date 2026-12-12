// Marketing page: headline + one CTA over the trip's receipt pile, which scroll-assembles into the real ledger.
import Link from "next/link";
import { ReceiptPile } from "../components/landing/ReceiptPile";
import { SmoothScroll } from "../components/landing/SmoothScroll";
import { Logo } from "../components/Logo";
import { REPO_URL } from "../lib/format";

const STEPS = [
  ["Add an expense", "Split it equally, by exact amounts, percentages or shares. The split always adds up to the total."],
  ["See who owes what", "Balances stay in the currency you spent. Nothing is converted behind your back."],
  ["Settle up", "Simplify a group's debts to the fewest payments, then record them as they happen."],
] as const;

const FOOTER = [["Download", "/download"], ["Privacy", "/privacy"], ["Delete account", "/delete-account"], ["GitHub", REPO_URL]] as const;
const link = "text-muted underline-offset-4 hover:text-text hover:underline";

export const DeletedNotice = () => (
  <p role="status" data-testid="deleted-notice" className="mx-auto mt-8 w-fit max-w-[calc(100%-40px)] rounded-full border border-border bg-surface px-5 py-2.5 text-center text-[14px] shadow-1">
    Your account was deleted.
  </p>
);

export function LandingView({ deleted }: { deleted?: boolean }) {
  return (
    <div className="min-h-dvh bg-bg">
      <SmoothScroll />
      {/* md+: 1fr|auto|1fr grid so the nav sits on the true center, whatever the side widths. */}
      <header className="sticky top-0 z-30 border-b border-dashed border-border-strong/70 bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 md:grid md:grid-cols-[1fr_auto_1fr] md:px-8">
          <Logo className="justify-self-start" />
          <nav data-testid="landing-nav" className="hidden items-center gap-7 text-[14px] font-medium md:flex">
            <a href="#how" className={link}>How it works</a>
            <a href={REPO_URL} className={link}>GitHub</a>
          </nav>
          <Link href="/login" className="inline-flex h-10 items-center justify-self-end rounded-full border border-border-strong px-5 font-semibold hover:bg-bg-subtle">Sign in</Link>
        </div>
      </header>

      {deleted && <DeletedNotice />}
      <ReceiptPile>
      <section className="mx-auto max-w-3xl px-5 pt-14 text-center md:pt-20">
        <h1 className="font-display text-[48px] leading-[52px] tracking-[-0.035em] md:text-[76px] md:leading-[80px]">
          Who owes what, <em className="font-accent">sorted.</em>
        </h1>
        <p className="mx-auto mt-5 max-w-lg text-[17px] leading-[26px] text-muted">
          Add a shared expense, see everyone&apos;s balance, record the payback. Free and open source.
        </p>
        <Link href="/login" data-testid="landing-cta" className="mt-8 inline-flex h-12 items-center rounded-full bg-ink px-7 text-[16px] font-semibold text-on-ink transition hover:opacity-90 active:scale-[.97]">
          Start a group
        </Link>
      </section>
      </ReceiptPile>

      <section id="how" aria-labelledby="how-title" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-24 md:px-8">
        <h2 id="how-title" className="font-display text-[36px] leading-[40px] tracking-[-0.01em]">How it works</h2>
        <ul className="mt-8 grid gap-8 border-t border-border pt-8 md:grid-cols-3">
          {STEPS.map(([t, b]) => (
            <li key={t}>
              <h3 className="text-[17px] font-semibold">{t}</h3>
              <p className="mt-2 text-muted">{b}</p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[14px] md:px-8">
          <Logo />
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            {FOOTER.map(([l, href]) => <a key={l} href={href} className={link}>{l}</a>)}
          </nav>
        </div>
      </footer>
    </div>
  );
}

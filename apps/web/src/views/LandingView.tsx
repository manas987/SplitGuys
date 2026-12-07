// Marketing hero (design-system group A): floating pill nav, serif display, halftone landscape. Server component.
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Landscape } from "../components/Landscape";
import { Logo } from "../components/Logo";

const PREVIEW = [
  ["Hotel", "Alice paid ₹9,000.00", "you borrowed", "₹3,000.00", "text-owe"],
  ["Scuba", "2 people paid ₹6,000.00", "you lent", "₹2,400.00", "text-owed"],
  ["Dinner", "You paid $90.00", "you lent", "$45.00", "text-owed"],
] as const;

/** A framed product preview under the hero (audit #16): what a group ledger looks like. */
function SplitPreview() {
  return (
    <section aria-label="Product preview" className="mx-auto -mt-16 max-w-xl px-5 md:-mt-24">
      <div className="relative z-10 rounded-xl border border-border bg-surface p-5 shadow-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="micro text-muted">Goa Trip · 4 people</p>
            <p className="mt-1 font-serif text-[28px] leading-[34px]">You are owed <span className="text-owed-display">₹4,800.00</span></p>
          </div>
          <span className="rounded-full bg-owed-bg px-2.5 py-1 text-[13px] font-semibold text-owed">simplified</span>
        </div>
        <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
          {PREVIEW.map(([t, meta, word, amt, tone]) => (
            <li key={t} className="flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t}</span>
                <span className="block truncate text-[13px] text-muted">{meta}</span>
              </span>
              <span className={`flex flex-col items-end ${tone}`}>
                <span className="micro">{word}</span>
                <span className="font-semibold tabular-nums">{amt}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const FEATURES = [
  ["Every way to split", "Equally, by exact amounts, percentages, shares or adjustments — with live previews that always add up."],
  ["Many currencies, no guessing", "Balances stay in the currency you spent. Nothing is silently converted."],
  ["Fewer payments", "Simplify debts in a group so everyone settles up with the fewest transfers."],
] as const;

export const DeletedNotice = () => (
  <p role="status" data-testid="deleted-notice" className="mx-auto mt-8 w-fit max-w-[calc(100%-40px)] rounded-full border border-border bg-surface px-5 py-2.5 text-center text-[14px] shadow-1">
    Your account was deleted. Thanks for splitting with us.
  </p>
);

export function LandingView({ deleted }: { deleted?: boolean }) {
  return (
    <div className="min-h-dvh bg-bg">
      {/* md+: 1fr|auto|1fr grid so the nav pill sits on the true center, whatever the side widths. */}
      <header className="sticky top-4 z-20 mx-auto flex max-w-[1200px] items-center justify-between px-5 md:grid md:grid-cols-[1fr_auto_1fr] md:px-8">
        <Logo className="justify-self-start" />
        <nav data-testid="landing-nav" className="glass hidden items-center gap-1 rounded-full border border-border p-1 shadow-1 md:flex">
          {["How it works", "Open source"].map((l, i) => (
            <a key={l} href={i ? "https://github.com/" : "#how"} className="rounded-full px-4 py-2 text-[14px] font-medium text-muted transition hover:bg-surface hover:text-text">{l}</a>
          ))}
        </nav>
        <div className="flex items-center gap-2 justify-self-end">
          <Link href="/login" className="inline-flex h-10 items-center rounded-full px-3 font-semibold hover:bg-bg-subtle sm:px-4">Sign in</Link>
          <Link href="/login" className="inline-flex h-10 items-center rounded-full bg-ink px-5 font-semibold text-on-ink transition hover:opacity-90">Get started</Link>
        </div>
      </header>

      {deleted && <DeletedNotice />}
      <section className="relative overflow-hidden">
        <div className="relative z-10 mx-auto max-w-3xl px-5 pb-[min(42vw,420px)] pt-24 text-center md:pt-32">
          <h1 className="font-serif text-[48px] leading-[52px] tracking-[-0.01em] md:text-[80px] md:leading-[84px]">
            Split the bill, <br className="hidden sm:block" /><em className="italic">not the friendship.</em>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-[17px] leading-[26px] text-muted">
            A calm, open-source ledger for trips, flats and dinners. Add what you spent, see who owes whom, settle up when you&apos;re ready.
          </p>
          <Link href="/login" data-testid="landing-cta" className="mt-10 inline-flex h-14 items-center gap-3 rounded-full bg-ink pl-7 pr-2 text-[17px] font-semibold text-on-ink transition hover:opacity-90 active:scale-[.97]">
            Start splitting
            <span className="inline-flex size-10 items-center justify-center rounded-full bg-on-ink text-ink"><ArrowRight className="size-5" /></span>
          </Link>
        </div>
        <Landscape className="absolute inset-x-0 bottom-0 h-[min(48vw,520px)] w-full" />
      </section>

      <SplitPreview />

      <section id="how" className="scroll-mt-24 mx-auto grid max-w-[1200px] gap-4 px-5 py-20 md:grid-cols-3 md:px-8">
        {FEATURES.map(([t, b], i) => (
          <div key={t} className="rounded-lg border border-border bg-surface p-6">
            <p className="font-serif text-[40px] leading-none text-muted" aria-hidden>0{i + 1}</p>
            <h2 className="mt-6 text-[20px] font-semibold tracking-[-0.01em]">{t}</h2>
            <p className="mt-2 text-muted">{b}</p>
          </div>
        ))}
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[13px] text-muted md:px-8">
          <Logo />
          <span>Open source · Balances per currency · No ads, ever.</span>
        </div>
      </footer>
    </div>
  );
}

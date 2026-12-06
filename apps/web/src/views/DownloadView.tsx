// Public /download page. Android ships through Google Play only; iPhone users install the web app.
import { Smartphone } from "lucide-react";
import Link from "next/link";
import { Logo } from "../components/Logo";
import { buttonStyles } from "../components/ui/button";

export function DownloadView({ playUrl }: { playUrl?: string }) {
  return (
    <main className="flex min-h-dvh flex-col items-center bg-bg px-5 py-10">
      <Logo />
      {/* data-testid="download-card" is the centered column; e2e asserts its center == viewport center. */}
      <div data-testid="download-card" className="my-auto w-full max-w-md py-10 text-center">
        <h1 className="font-serif text-[44px] leading-[48px] tracking-[-0.01em]">SplitGuys <em className="italic">on your phone</em></h1>
        <p className="mt-3 text-muted">The same calm ledger, wherever you are.</p>

        <section aria-labelledby="android" className="mt-10 rounded-lg border border-border bg-surface p-6">
          <h2 id="android" className="micro text-muted">Android</h2>
          {playUrl ? (
            <a href={playUrl} data-testid="download-play" rel="noopener" className={buttonStyles({ size: "lg", className: "mt-4 w-full" })}>
              <PlayMark /> Get it on Google Play
            </a>
          ) : (
            <p data-testid="download-play-soon" className="mt-3 text-[15px]">Android — coming soon to Google Play</p>
          )}
        </section>

        <section aria-labelledby="iphone" className="mt-4 rounded-lg border border-border bg-surface p-6">
          <h2 id="iphone" className="micro text-muted">iPhone</h2>
          <p className="mt-3 text-[15px]">Coming to the App Store later — meanwhile add SplitGuys to your Home Screen from Safari (Share → Add to Home Screen).</p>
          <Link href="/login" className={buttonStyles({ variant: "secondary", className: "mt-4" })}>
            <Smartphone className="size-4" aria-hidden /> Open the web app
          </Link>
        </section>

        <p className="mt-8 text-[13px] text-muted">
          <Link href="/privacy" className="underline-offset-4 hover:text-text hover:underline">Privacy</Link>
        </p>
      </div>
    </main>
  );
}

/** Plain triangle in our ink — a text badge in our style, not Google's trademarked artwork. */
const PlayMark = () => (
  <svg viewBox="0 0 16 16" className="size-4" aria-hidden><path d="M3 1.5v13L14 8z" fill="currentColor" /></svg>
);

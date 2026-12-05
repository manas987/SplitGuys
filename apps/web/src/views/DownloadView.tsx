// Public Android download page (/download). Server-rendered; `release` comes from the Download service.
import { Download } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { Logo } from "../components/Logo";
import { buttonStyles } from "../components/ui/button";
import type { Release } from "../server/features/Download/downloadService";

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export function DownloadView({ release }: { release: Release | null }) {
  return (
    <main className="min-h-dvh bg-bg">
      <div className="mx-auto w-full max-w-xl px-5 py-10">
        <Logo />
        {!release ? (
          <div data-testid="download-empty" className="mt-10">
            <EmptyState title="No Android build yet." body="The app hasn't been published here. Check back soon — the web app works on any phone in the meantime." />
          </div>
        ) : (
          <section className="mt-12">
            <p className="micro text-muted">Android app</p>
            <h1 className="mt-2 font-serif text-[48px] leading-[52px] tracking-[-0.01em]">Splitwise, <em className="italic">in your pocket.</em></h1>
            <dl className="mt-8 divide-y divide-border rounded-lg border border-border bg-surface text-[15px]">
              <div className="flex justify-between px-4 py-3"><dt className="text-muted">Version</dt><dd data-testid="download-version" className="font-semibold tabular-nums">{release.version}</dd></div>
              <div className="flex justify-between px-4 py-3"><dt className="text-muted">Size</dt><dd className="tabular-nums">{mb(release.size)}</dd></div>
              <div className="px-4 py-3">
                <dt className="text-muted">SHA-256</dt>
                <dd data-testid="download-sha256" className="mt-1 break-all font-mono text-[13px]">{release.sha256}</dd>
              </div>
            </dl>
            <a href="/api/download/android" download={release.fileName} data-testid="download-android" className={buttonStyles({ size: "lg", className: "mt-6 w-full" })}>
              <Download className="size-4" aria-hidden /> Download for Android
            </a>
            <div className="mt-8 space-y-2 text-[14px] text-muted">
              <p>Requires Android 7.0 or newer on a 64-bit ARM (arm64) device.</p>
              <p>This APK isn&apos;t from the Play Store, so Android will ask you to allow installs from unknown sources for your browser. Allow it once, open the file, then turn it back off.</p>
              <p>To verify the file, compare its SHA-256 with the value above.</p>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

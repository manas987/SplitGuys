// Dashboard balance hero: with exchange rates, several currencies fold into one ≈ total in the default currency;
// without them (or one currency) it's one exact row per currency (default first).
// Each row is the net; when both sides are non-zero, a line under it shows the math ("$X you owe − $Y owed to you").
import { balanceTone, combineTotals, ratesLabel, type Rates } from "@repo/core";
import type { Balances } from "@repo/validator/responses";
import { cn } from "../lib/cn";
import { MoneyText } from "./MoneyText";

type Totals = Balances["totals"];
const DISPLAY = { owed: "text-owed-display", owe: "text-owe-display", settled: "text-muted" };

export function BalanceHero({ totals, defaultCurrency, rates, ratesAt }: { totals: Totals; defaultCurrency?: string; rates?: Rates; ratesAt?: string }) {
  const open = totals
    .filter((t) => t.netMinor !== "0" || t.owedToMeMinor !== "0" || t.iOweMinor !== "0")
    .sort((a, b) => Number(b.currencyCode === defaultCurrency) - Number(a.currencyCode === defaultCurrency));
  const combined = rates && defaultCurrency ? combineTotals(open, defaultCurrency, rates) : null;
  const lines = combined ? [combined] : open;
  const multi = lines.length > 1;
  return (
    <section data-testid="balance-hero" className="rounded-xl border border-border bg-surface p-6 md:p-8">
      <p className="micro text-muted">Total balance</p>
      {lines.length === 0 ? (
        <p className="mt-2 font-display text-[40px] leading-[44px] tracking-[-0.01em]">You&apos;re all settled up.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {lines.map((t) => {
            const { tone, word } = balanceTone(t.netMinor);
            return (
              <li key={t.currencyCode} className="py-4 first:pt-0 last:pb-0">
                <p data-testid={`dashboard-balance-${t.currencyCode}`} data-minor={t.netMinor} className="flex flex-wrap items-baseline gap-x-3">
                  {multi && <span className="micro w-10 text-muted">{t.currencyCode}</span>}
                  {combined && <span className="font-display text-[28px] text-muted md:text-[36px]" title="Approximate">≈</span>}
                  <MoneyText minor={t.netMinor} currency={t.currencyCode} abs className={cn("font-display text-[36px] leading-[44px] tracking-[-0.01em] md:text-[44px] md:leading-[52px]", DISPLAY[tone])} />
                  <span className="text-[15px] text-muted">{word}</span>
                </p>
                {t.iOweMinor !== "0" && t.owedToMeMinor !== "0" && (
                  <p className={cn("text-[14px] text-muted", multi && "md:pl-[52px]")}>
                    <MoneyText minor={t.iOweMinor} currency={t.currencyCode} className="font-semibold text-owe" /> you owe
                    {" − "}
                    <MoneyText minor={t.owedToMeMinor} currency={t.currencyCode} className="font-semibold text-owed" /> owed to you
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {combined && <p className="mt-3 text-[13px] text-faint">Converted from {open.map((t) => t.currencyCode).join(", ")} at {ratesLabel(ratesAt)}</p>}
    </section>
  );
}

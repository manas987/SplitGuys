// Dashboard balance hero: default currency as the display line, other currencies in a smaller row,
// then "you owe" / "you are owed" tiles listing only non-zero amounts.
import type { Balances } from "@repo/validator/responses";
import { balanceTone } from "../lib/format";
import { cn } from "../lib/cn";
import { MoneyText } from "./MoneyText";

type Totals = Balances["totals"];
const DISPLAY = { owed: "text-owed-display", owe: "text-owe-display", settled: "" };

export function BalanceHero({ totals, defaultCurrency }: { totals: Totals; defaultCurrency?: string }) {
  const lines = totals
    .filter((t) => t.netMinor !== "0" || t.owedToMeMinor !== "0" || t.iOweMinor !== "0")
    .sort((a, b) => Number(b.currencyCode === defaultCurrency) - Number(a.currencyCode === defaultCurrency));
  const [first, ...rest] = lines;
  return (
    <section data-testid="balance-hero" className="relative overflow-hidden rounded-xl border border-border bg-surface p-6 md:p-8">
      <div className="halftone pointer-events-none absolute -right-10 -top-10 size-56 rounded-full opacity-25" aria-hidden />
      <p className="micro text-muted">Total balance</p>
      {!first ? (
        <p className="mt-2 font-serif text-[40px] leading-[44px] tracking-[-0.01em]">You&apos;re all settled up.</p>
      ) : (
        <>
          <p data-testid={`dashboard-balance-${first.currencyCode}`} data-minor={first.netMinor} className="mt-2 flex flex-wrap items-baseline gap-x-3">
            <MoneyText minor={first.netMinor} currency={first.currencyCode} abs className={cn("font-serif text-[40px] leading-[48px] tracking-[-0.01em] md:text-[48px] md:leading-[56px]", DISPLAY[balanceTone(first.netMinor).tone])} />
            <span className="text-[15px] text-muted">{balanceTone(first.netMinor).word}</span>
          </p>
          {rest.length > 0 && (
            <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
              {rest.map((t) => {
                const { tone, word } = balanceTone(t.netMinor);
                return (
                  <li key={t.currencyCode} data-testid={`dashboard-balance-${t.currencyCode}`} data-minor={t.netMinor} className="flex items-baseline gap-2">
                    <span className="text-[13px] text-muted">+</span>
                    <MoneyText minor={t.netMinor} currency={t.currencyCode} abs className={cn("font-serif text-[24px] leading-[30px]", DISPLAY[tone])} />
                    <span className="text-[13px] text-muted">{word}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-6 grid grid-cols-2 gap-3">
            {(["iOweMinor", "owedToMeMinor"] as const).map((k) => {
              const shown = lines.filter((t) => t[k] !== "0");
              return (
                <div key={k} className="rounded-lg bg-bg-subtle px-4 py-3">
                  <p className="micro text-muted">{k === "iOweMinor" ? "You owe" : "You are owed"}</p>
                  {shown.length === 0 && <p className="font-serif text-[28px] leading-[34px] text-muted">—</p>}
                  {shown.map((t) => (
                    <MoneyText key={t.currencyCode} minor={t[k]} currency={t.currencyCode} className={cn("block font-serif text-[28px] leading-[34px]", k === "iOweMinor" ? "text-owe-display" : "text-owed-display")} />
                  ))}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

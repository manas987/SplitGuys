"use client";
// Hero stage: the trip's mess (receipts, a UPI screenshot, a booking) is scattered under the headline;
// scrolling pins the stage and the pieces fly into the ledger card while the balance counts up.
// JS only writes one CSS variable (--p, scroll progress 0→1); every transform is CSS from it.
// Reduced motion: no pinning, no pile, the ledger simply sits under the headline.
import { formatMoney } from "@repo/core";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Bill, Booking, Coin, Polaroid, StickyNote, UpiScreen } from "./Debris";
import { LedgerPreview, MY_NET } from "./LedgerPreview";
import { TRIP } from "./trip";

/** Start offset from the centre (vw, vh, deg) and when in the scroll it starts flying in. */
const PILE: [ReactNode, number, number, number, number, string?][] = [
  [<Bill key="bill" />, -29, 17, -9, 0],
  [<UpiScreen key="upi" />, 27, 21, 8, 0.05],
  [<Booking key="booking" />, -4, 31, 3, 0.1],
  [<Polaroid key="polaroid" />, 34, -9, 10, 0.15, "hidden sm:block"],
  [<StickyNote key="note" />, -35, -11, -7, 0.2, "hidden sm:block"],
  [<Coin key="coin" />, 15, 37, 12, 0.24, "hidden sm:block"],
];
const ledgerIn = (p: number) => Math.min(1, Math.max(0, (p - 0.3) / 0.45));
const css = (s: Record<string, string | number>) => s as CSSProperties;
const mono = "font-mono text-[11px] uppercase leading-4 tracking-[0.08em] text-muted";

export function ReceiptPile({ children }: { children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stage.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const balance = el.querySelector<HTMLElement>("[data-balance]");
    let frame = 0;
    const update = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
      const l = ledgerIn(p);
      el.style.setProperty("--p", p.toFixed(4));
      if (balance) balance.textContent = formatMoney((MY_NET * BigInt(Math.round(l * 1000))) / 1000n, "INR");
    };
    const onScroll = () => (frame ||= requestAnimationFrame(update));
    update();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => (removeEventListener("scroll", onScroll), removeEventListener("resize", onScroll), cancelAnimationFrame(frame));
  }, []);

  return (
    <div ref={stage} style={css({ "--p": 0 })} className="relative h-[260vh] motion-reduce:h-auto">
      {/* Field-guide frame: dashed column rules at the content edges. */}
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 w-[min(1200px,100%)] -translate-x-1/2 border-x border-dashed border-border-strong/70" />
      <div className="sticky top-16 h-[calc(100dvh-4rem)] overflow-hidden motion-reduce:static motion-reduce:h-auto motion-reduce:overflow-visible">
        <p aria-hidden className={`${mono} pointer-events-none absolute left-[max(20px,calc(50%-568px))] top-[24%] hidden lg:block`}>Four friends. One trip.<br />Zero awkward maths.</p>
        <p aria-hidden className={`${mono} pointer-events-none absolute right-[max(20px,calc(50%-568px))] top-[24%] hidden text-right lg:block`}>Trip 01<br />{TRIP.place} · Dec 2026</p>

        <div className="relative z-10 transition-none motion-reduce:transform-none! motion-reduce:opacity-100!"
          style={css({ "--h": "clamp(0, calc(var(--p) / 0.3), 1)", opacity: "calc(1 - var(--h))", transform: "translateY(calc(var(--h) * -80px))" })}>
          {children}
        </div>

        <div aria-hidden className="motion-reduce:hidden">
          {PILE.map(([node, x, y, r, d, cls]) => (
            <div key={d} className={`absolute left-1/2 top-1/2 ${cls ?? ""}`} style={css({
              "--e": `clamp(0, calc((var(--p) - ${d}) / 0.4), 1)`,
              transform: `translate(-50%, -50%) translate(calc(${x}vw * (1 - var(--e))), calc(${y}vh * (1 - var(--e)))) rotate(calc(${r}deg * (1 - var(--e)))) scale(calc(1 - 0.7 * var(--e)))`,
              opacity: "calc(1 - var(--e) * var(--e))",
            })}>{node}</div>
          ))}
        </div>

        {/* pointer-events-none: while faded out it sits over the hero and swallowed "Start a group" clicks (hunt #89). */}
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-5 motion-reduce:static motion-reduce:mt-14 motion-reduce:transform-none! motion-reduce:opacity-100!"
          style={css({ "--l": "clamp(0, calc((var(--p) - 0.3) / 0.45), 1)", opacity: "var(--l)", transform: "translateY(calc((1 - var(--l)) * 40vh)) scale(calc(0.94 + 0.06 * var(--l)))" })}>
          <LedgerPreview className="w-full max-w-2xl" />
        </div>

      </div>
    </div>
  );
}

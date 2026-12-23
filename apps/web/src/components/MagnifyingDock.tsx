"use client";
// Magnifying dock, after Bencho's (MIT, bencho.dev/licence), turned vertical for the 72px icon rail.
// It IS the main nav: same links, same active pill. Expanded (`wide`) it switches itself off in globals.css.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import "./MagnifyingDock.css";
import { cn } from "../lib/cn";
import { NAV, isActive } from "./nav";

/* ══ dock, distance based magnification ═══════════════════
   Scale falls off with distance from the cursor rather than
   applying only to the hovered item, which is what stops it
   reading as a row of buttons that happen to grow. */

export function MagnifyingDock({
  itemClass,
  /* what the glyph under the cursor grows to */
  magnify = 1.32,
  /* how many neighbours either side feel it. This is the knob
     that decides whether the dock reads as a row of buttons
     that happen to grow or as a sheet being pushed up from
     underneath — at 0 it is the former, and no amount of
     magnification rescues it. */
  spread = 2,
  /* how far the nearest glyph moves out of the rail. Sideways
     here, since the rail is the bar; kept small, because the
     active pill is only 48px wide and the glyph must stay in it. */
  lift = 4,
  /* the name that appears beside whatever is under the cursor */
  labels = true,
}: {
  itemClass: string;
  magnify?: number;
  spread?: number;
  lift?: number;
  labels?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [hover, setHover] = useState<number | null>(null);

  /* ── THE BAR READS THE POINTER, THE ITEMS DO NOT ─────────
     Each item used to carry its own onMouseEnter, which fails
     on a touch screen twice over. A mouse event is the smaller
     half of it — the real problem is that a touch is captured
     to whatever it started on, so sliding a finger along the
     dock keeps sending every event to the first icon you
     landed on and nothing else ever learns the finger arrived.

     One handler on the bar, and the index comes from where the
     pointer is: the nearest item centre to the pointer's y.
     Measured rather than derived from the index, because the
     geometry moves as you sweep, and an arithmetic guess
     would lag it. */
  const bar = useRef<HTMLElement | null>(null);
  const down = useRef(false);
  /* set when a finger has already chosen on lift, so the click
     the browser sends afterwards — aimed at whichever item the
     touch STARTED on, which is not the one it ended over — does
     not undo the choice. A mouse never sets it. */
  const chose = useRef(false);

  const at = (clientY: number) => {
    const items = bar.current?.querySelectorAll(".gdock-item");
    if (!items?.length) return null;
    let best = 0;
    let gap = Infinity;
    items.forEach((el, i) => {
      const b = el.getBoundingClientRect();
      const d = Math.abs(clientY - (b.top + b.height / 2));
      if (d < gap) { gap = d; best = i; }
    });
    return best;
  };

  const track = (e: React.PointerEvent) => {
    /* a mouse magnifies on hover, the way it always did; a
       finger has to be down, or the bar would answer a scroll
       passing over it */
    if (e.pointerType !== "mouse" && !down.current) return;
    setHover(at(e.clientY));
  };

  return (
    <>
    <nav
      className="gdock mt-4 space-y-0.5 px-3 wide:px-4"
      aria-label="Main"
      ref={bar}
      /* ── CAPTURE PHASE, and no pointer capture ───────────
         The phase is capture so this runs top-down, before any
         child can stop the event. What this does NOT do is call
         setPointerCapture: the touch is already captured to the
         item it began on, and those events reach here with their
         real coordinates, which is all this needs. Capturing on
         the bar as well would retarget the click and take it
         from the item — breaking the mouse to fix the finger. */
      onPointerDownCapture={(e) => {
        down.current = true;
        /* ── disarmed HERE, not by the click ────────────────
           A finger that lands on one item and lifts over another
           is a drag, and a browser is entitled to send no click
           at all, so a flag cleared by the click would stay armed
           and eat the next real mouse click. Cleared at the start
           of the next gesture instead, which is true whatever the
           browser decided to do with the last one. */
        chose.current = false;
        setHover(at(e.clientY));
      }}
      onPointerMoveCapture={track}
      /* ── and the touch has to CHOOSE something ────────────
         The lift is where a finger picks: whichever item it came
         to rest over. A mouse is untouched by this — it still
         clicks the link. */
      onPointerUpCapture={(e) => {
        if (down.current && e.pointerType !== "mouse") {
          const i = at(e.clientY);
          if (i !== null) {
            chose.current = true;
            if (!isActive(pathname, NAV[i]!.href)) router.push(NAV[i]!.href);
          }
        }
        down.current = false;
        if (e.pointerType !== "mouse") setHover(null);
      }}
      onPointerCancelCapture={() => { down.current = false; setHover(null); }}
      onPointerLeave={() => { if (!down.current) setHover(null); }}
    >
      {NAV.map(({ href, label, icon: Icon }, i) => {
        const d = hover === null ? 99 : Math.abs(i - hover);
        /* A raised cosine over the reach: 1 under the cursor,
           easing to 0 at the edge of the reach, and flat zero
           past it. */
        const f = d > spread ? 0 : (1 + Math.cos((Math.PI * d) / (spread + 1))) / 2;
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            data-near={d <= 1 ? d : undefined}
            className={cn(itemClass, "gdock-item justify-center wide:justify-start", active && "bg-surface text-text shadow-1")}
            /* the lift already chose — see `chose` */
            onClick={(e) => { if (chose.current) e.preventDefault(); chose.current = false; }} // one click only: a later Enter must navigate (hunt #97)
          >
            {/* the glyph magnifies, not the link. Scaling the whole
                item would drag the active pill along with it. */}
            <span className="gdock-glyph" style={{ transform: `translateX(${lift * f}px) scale(${1 + (magnify - 1) * f})` }}>
              <Icon className="size-[18px] shrink-0" strokeWidth={1.75} />
            </span>
            <span className="hidden wide:inline">{label}</span>
          </Link>
        );
      })}
    </nav>
    {/* outside the nav: it's decoration (aria-hidden), not a second copy of the link names */}
    {labels && <DockTip bar={bar} at={hover} />}
    </>
  );
}

/* ── ONE TIP THAT TRAVELS ─────────────────────────────────
   Not a label per icon blinking on and off, but one pill that
   slides to whichever icon is under the pointer and changes
   width to fit the new word as it goes, both on one short curve.
   It keeps the last word while it fades, so leaving the dock does
   not empty it mid-fade. Fixed-positioned (from the item's rect)
   because the sidebar clips overflow, and it lives outside it. */
function DockTip({ bar, at }: { bar: React.RefObject<HTMLElement | null>; at: number | null }) {
  const [last, setLast] = useState(0);
  const [place, setPlace] = useState<{ x: number; y: number; w: number } | null>(null);
  const word = useRef<HTMLSpanElement>(null);
  /* the first placing must not slide in from the corner:
     until it has been placed once it moves without a transition */
  const [ready, setReady] = useState(false);
  if (at !== null && at !== last) setLast(at);

  useLayoutEffect(() => {
    const nav = bar.current;
    const item = nav?.querySelectorAll<HTMLElement>(".gdock-item")[last];
    const text = word.current;
    if (!nav || !item || !text) return;
    /* the item's box, not the glyph's, so the glyph's own scale does not skew it */
    const r = item.getBoundingClientRect();
    setPlace({ x: nav.getBoundingClientRect().right + 8, y: r.top + r.height / 2 - 16, w: Math.ceil(text.scrollWidth) + 24 });
  }, [last, at, bar]);
  useLayoutEffect(() => {
    if (!place || ready) return;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [place, ready]);

  return (
    <span
      className="gdock-tip"
      aria-hidden="true"
      data-on={at !== null && !!place}
      data-ready={ready || undefined}
      style={place ? { width: place.w, transform: `translate(${place.x}px, ${place.y}px)` } : undefined}
    >
      <span ref={word}>{NAV[last]!.label}</span>
    </span>
  );
}

"use client";
// <md: floating glass pill, five slots with a centered ink FAB.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, House, Plus, User, Users } from "lucide-react";
import { cn } from "../lib/cn";
import { isActive } from "./nav";

// Account lives behind the avatar at the top of Home (phones), so Friends gets a tab.
const LEFT = [{ href: "/dashboard", label: "Home", icon: House }, { href: "/friends", label: "Friends", icon: User }];
const RIGHT = [{ href: "/groups", label: "Groups", icon: Users }, { href: "/activity", label: "Activity", icon: Activity }];

/** True while the page scrolls down (hide the pill); scrolling up or reaching the top shows it again. */
function useHideOnScroll() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setHidden(y > last && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return hidden;
}

export function MobileNav({ onAdd }: { onAdd: () => void }) {
  const pathname = usePathname();
  const hidden = useHideOnScroll();
  const item = ({ href, label, icon: Icon }: (typeof LEFT)[number]) => {
    const on = isActive(pathname, href) || (href === "/dashboard" && pathname.startsWith("/account"));
    return (
      <Link key={href} href={href} className={cn("flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold text-muted transition", on && "bg-surface text-text shadow-1")}>
        <Icon className="size-5" strokeWidth={on ? 2.25 : 1.75} />
        {label}
      </Link>
    );
  };
  return (
    <nav aria-label="Main" className={cn("glass fixed inset-x-4 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 flex h-16 items-center gap-1 rounded-full border border-border px-2 shadow-2 transition-transform duration-300 ease-soft md:hidden", hidden && "translate-y-[calc(100%+24px)]")}>
      {LEFT.map(item)}
      <button onClick={onAdd} aria-label="Add expense" data-testid="fab-add" className="mx-1 inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-ink text-on-ink shadow-2 transition active:scale-[.97]">
        <Plus className="size-6" />
      </button>
      {RIGHT.map(item)}
    </nav>
  );
}

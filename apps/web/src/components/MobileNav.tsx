"use client";
// <md: floating glass pill, five slots with a centered ink FAB (design-system "Tabs / navigation").
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, House, Plus, User, Users } from "lucide-react";
import { cn } from "../lib/cn";
import { isActive } from "./nav";

const LEFT = [{ href: "/dashboard", label: "Home", icon: House }, { href: "/groups", label: "Groups", icon: Users }];
const RIGHT = [{ href: "/activity", label: "Activity", icon: Activity }, { href: "/account", label: "Account", icon: User }];

export function MobileNav({ onAdd }: { onAdd: () => void }) {
  const pathname = usePathname();
  const item = ({ href, label, icon: Icon }: (typeof LEFT)[number]) => {
    const on = isActive(pathname, href) || (href === "/dashboard" && pathname.startsWith("/friends"));
    return (
      <Link key={href} href={href} className={cn("flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold text-muted transition", on && "bg-surface text-text shadow-1")}>
        <Icon className="size-5" strokeWidth={on ? 2.25 : 1.75} />
        {label}
      </Link>
    );
  };
  return (
    <nav aria-label="Main" className="glass fixed inset-x-4 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 flex h-16 items-center gap-1 rounded-full border border-border px-2 shadow-2 md:hidden">
      {LEFT.map(item)}
      <button onClick={onAdd} aria-label="Add expense" data-testid="fab-add" className="mx-1 inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-ink text-on-ink shadow-2 transition active:scale-[.97]">
        <Plus className="size-6" />
      </button>
      {RIGHT.map(item)}
    </nav>
  );
}

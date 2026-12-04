"use client";
// ≥lg: 248px sidebar (Recline / Helvetica style). md–lg: 72px icon rail. Hidden below md.
import { useBalances, useGroups, useMe } from "@repo/api-client/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { cn } from "../lib/cn";
import { Avatar } from "./Avatar";
import { Logo } from "./Logo";
import { NAV, isActive } from "./nav";

function dot(balances: { amountMinor: string }[] | undefined) {
  const vals = (balances ?? []).map((b) => BigInt(b.amountMinor)).filter((v) => v !== 0n);
  if (vals.length === 0) return "bg-border-strong";
  return vals.every((v) => v > 0n) ? "bg-owed" : vals.every((v) => v < 0n) ? "bg-owe" : "bg-accent";
}

export function Sidebar({ onAdd }: { onAdd: () => void }) {
  const pathname = usePathname();
  const me = useMe().data;
  const groups = useGroups().data ?? [];
  const friends = useBalances().data?.friends ?? [];
  const link = "flex h-10 items-center gap-3 rounded-md px-3 text-[14px] font-medium text-muted transition-colors hover:bg-surface hover:text-text";

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[72px] flex-col border-r border-border bg-bg-subtle md:flex lg:w-[248px]">
      <div className="flex h-[72px] items-center justify-center px-5 lg:justify-start">
        <Logo href="/dashboard" className="lg:hidden" compact />
        <Logo href="/dashboard" className="hidden lg:inline-flex" />
      </div>
      <div className="px-3 lg:px-4">
        <button onClick={onAdd} data-testid="sidebar-add-expense" className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-ink font-semibold text-on-ink transition hover:opacity-90 active:scale-[.97]">
          <Plus className="size-4" /> <span className="hidden lg:inline">Add expense</span>
        </button>
      </div>
      <nav className="mt-4 space-y-0.5 px-3 lg:px-4" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} title={label} className={cn(link, "justify-center lg:justify-start", isActive(pathname, href) && "bg-surface text-text shadow-1")}>
            <Icon className="size-[18px] shrink-0" strokeWidth={1.75} />
            <span className="hidden lg:inline">{label}</span>
          </Link>
        ))}
      </nav>
      <div className="mt-6 hidden min-h-0 flex-1 overflow-y-auto px-4 lg:block">
        <p className="micro mb-1 px-3 text-faint">Groups</p>
        {groups.map((g) => (
          <Link key={g.id} href={`/groups/${g.id}`} className={cn(link, "h-9", pathname.startsWith(`/groups/${g.id}`) && "bg-surface text-text")}>
            <span className={cn("size-1.5 shrink-0 rounded-full", dot(g.myBalances))} />
            <span className="truncate">{g.name}</span>
          </Link>
        ))}
        <p className="micro mb-1 mt-5 px-3 text-faint">Friends</p>
        {friends.map((f) => (
          <Link key={f.user.id} href={`/friends/${f.user.id}`} className={cn(link, "h-9", pathname === `/friends/${f.user.id}` && "bg-surface text-text")}>
            <span className={cn("size-1.5 shrink-0 rounded-full", dot(f.balances))} />
            <span className="truncate">{f.user.name}</span>
          </Link>
        ))}
      </div>
      <div className="mt-auto p-3 lg:p-4">
        {me && (
          <Link href="/account" className="flex items-center justify-center gap-3 rounded-lg border border-border bg-surface p-2 transition hover:shadow-1 lg:justify-start lg:p-2.5">
            <Avatar user={me} size={32} />
            <span className="hidden min-w-0 lg:block">
              <span className="block truncate text-[14px] font-semibold">{me.name}</span>
              <span className="block truncate text-[12px] text-muted">{me.email}</span>
            </span>
          </Link>
        )}
      </div>
    </aside>
  );
}

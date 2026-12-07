"use client";
// ≥lg: 248px sidebar (Recline / Helvetica style), collapsible to the md 72px icon rail. Hidden below md.
// `wide:` = ≥lg and expanded (globals.css), so collapsed-at-lg reuses the rail styles as-is.
import { useBalances, useGroups, useMe } from "@repo/api-client/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { cn } from "../lib/cn";
import { Avatar } from "./Avatar";
import { Logo } from "./Logo";
import { NAV, isActive } from "./nav";
import { Skeleton } from "./States";

// Status marks differ in shape, not just color (audit #22): ● you owe, ○ owes you, ◐ mixed, – settled.
function Mark({ balances }: { balances: { amountMinor: string }[] | undefined }) {
  const vals = (balances ?? []).map((b) => BigInt(b.amountMinor)).filter((v) => v !== 0n);
  const [label, cls] =
    vals.length === 0 ? ["settled up", "h-0.5 w-2 rounded-full bg-border-strong"]
    : vals.every((v) => v > 0n) ? ["owes you", "size-2 rounded-full border-2 border-owed"]
    : vals.every((v) => v < 0n) ? ["you owe", "size-2 rounded-full bg-owe"]
    : ["mixed balances", "size-2 rounded-full border-2 border-accent bg-[linear-gradient(90deg,var(--accent)_50%,transparent_50%)]"];
  return (
    <span title={label} className="inline-flex w-2 shrink-0 justify-center">
      <span className={cls} aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

const Loading = () => (
  <div className="space-y-2 px-3 py-1" aria-hidden>
    <Skeleton className="h-3 w-24" />
    <Skeleton className="h-3 w-16" />
  </div>
);

export function Sidebar({ onAdd, collapsed, onToggle }: { onAdd: () => void; collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname();
  const me = useMe().data;
  const groupsQ = useGroups();
  const balancesQ = useBalances();
  const groups = groupsQ.data ?? [];
  const friends = balancesQ.data?.friends ?? [];
  const link = "flex h-10 items-center gap-3 rounded-md px-3 text-[14px] font-medium text-muted transition-colors hover:bg-surface hover:text-text";

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[72px] flex-col overflow-x-hidden border-r border-border bg-bg-subtle transition-[width] duration-200 ease-out md:flex wide:w-[248px]">
      <div className="flex h-[72px] shrink-0 items-center justify-center px-5 lg:h-auto lg:flex-col lg:gap-2 lg:py-4 wide:h-[72px] wide:flex-row wide:justify-between wide:py-0 wide:pr-3">
        <Logo href="/dashboard" className="wide:hidden" compact />
        <Logo href="/dashboard" className="hidden wide:inline-flex" />
        <button onClick={onToggle} data-testid="sidebar-toggle" aria-expanded={!collapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={`${collapsed ? "Expand" : "Collapse"} sidebar (⌘B)`} className="hidden size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-text lg:inline-flex">
          {collapsed ? <PanelLeftOpen className="size-[18px]" strokeWidth={1.75} /> : <PanelLeftClose className="size-[18px]" strokeWidth={1.75} />}
        </button>
      </div>
      <div className="px-3 wide:px-4">
        <button onClick={onAdd} data-testid="sidebar-add-expense" aria-label="Add expense" title="Add expense" className="flex h-10 w-full lg:mx-auto lg:w-10 wide:w-full items-center justify-center gap-2 rounded-full bg-ink font-semibold text-on-ink transition hover:opacity-90 active:scale-[.97]">
          <Plus className="size-4" /> <span className="hidden wide:inline">Add expense</span>
        </button>
      </div>
      <nav className="mt-4 space-y-0.5 px-3 wide:px-4" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} title={label} aria-label={label} className={cn(link, "justify-center wide:justify-start", isActive(pathname, href) && "bg-surface text-text shadow-1")}>
            <Icon className="size-[18px] shrink-0" strokeWidth={1.75} />
            <span className="hidden wide:inline">{label}</span>
          </Link>
        ))}
      </nav>
      <div data-testid="sidebar-lists" className="mt-6 hidden min-h-0 flex-1 overflow-y-auto px-4 wide:block">
        <p className="micro mb-1 px-3 text-muted">Groups</p>
        {groupsQ.isPending && <Loading />}
        {groupsQ.data?.length === 0 && <Link href="/groups?new=1" className={cn(link, "h-9 text-[13px]")}><Plus className="size-3.5" /> New group</Link>}
        {groups.map((g) => (
          <Link key={g.id} href={`/groups/${g.id}`} className={cn(link, "h-9", pathname.startsWith(`/groups/${g.id}`) && "bg-surface text-text")}>
            <Mark balances={g.myBalances} />
            <span className="truncate">{g.name}</span>
          </Link>
        ))}
        <p className="micro mb-1 mt-5 px-3 text-muted">Friends</p>
        {balancesQ.isPending && <Loading />}
        {balancesQ.data?.friends.length === 0 && <Link href="/friends?invite=1" className={cn(link, "h-9 text-[13px]")}><Plus className="size-3.5" /> Add friend</Link>}
        {friends.map((f) => (
          <Link key={f.user.id} href={`/friends/${f.user.id}`} className={cn(link, "h-9", pathname === `/friends/${f.user.id}` && "bg-surface text-text")}>
            <Mark balances={f.balances} />
            <span className="truncate">{f.user.name}</span>
          </Link>
        ))}
      </div>
      <div className="mt-auto p-3 wide:p-4">
        {me ? (
          <Link href="/account" title="Account" className="flex items-center justify-center gap-3 rounded-lg border border-border bg-surface p-2 transition hover:shadow-1 lg:border-transparent lg:bg-transparent lg:hover:shadow-none wide:justify-start wide:border-border wide:bg-surface wide:p-2.5 wide:hover:shadow-1">
            <Avatar user={me} size={32} />
            <span className="hidden min-w-0 flex-1 wide:block">
              <span className="block truncate text-[14px] font-semibold">{me.name}</span>
              <span className="block truncate text-[12px] text-muted">{me.email}</span>
            </span>
            <ChevronRight className="hidden size-4 shrink-0 text-muted wide:block" />
          </Link>
        ) : (
          <div className="flex items-center gap-3 rounded-lg border border-border bg-surface p-2 wide:p-2.5" aria-hidden>
            <Skeleton className="size-8 rounded-full" />
            <span className="hidden flex-1 space-y-1.5 wide:block"><Skeleton className="h-3 w-20" /><Skeleton className="h-2.5 w-28" /></span>
          </div>
        )}
      </div>
    </aside>
  );
}

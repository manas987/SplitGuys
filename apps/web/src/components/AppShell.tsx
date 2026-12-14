"use client";
// Desktop sidebar ≥lg, icon rail md, floating pill nav <md; overlays live here so every app page gets them.
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useLiveSync, useMe } from "@repo/api-client/react";
import { MobileNav } from "./MobileNav";
import { OfflineBanner } from "./OfflineBanner";
import { SIDEBAR_COOKIE } from "./nav";
import { Overlays } from "./Overlays";
import { Sidebar } from "./Sidebar";
import { ListSkeleton } from "./States";
import { Toaster } from "./Toaster";

function useOpenAdd() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return () => {
    const next = new URLSearchParams(params.toString());
    next.set("add", "1");
    const groupMatch = /^\/groups\/([^/]+)$/.exec(pathname);
    const friendMatch = /^\/friends\/([^/]+)$/.exec(pathname);
    if (groupMatch) next.set("groupId", groupMatch[1]!);
    if (friendMatch) next.set("friendId", friendMatch[1]!);
    router.push(`${pathname}?${next}`, { scroll: false });
  };
}

/** ≥lg sidebar collapse state: cookie-backed (server reads it for first paint) + Cmd/Ctrl+B outside text fields. */
function useSidebar(initial: boolean) {
  const [collapsed, setCollapsed] = useState(initial);
  const toggle = () => setCollapsed((c) => {
    document.cookie = `${SIDEBAR_COOKIE}=${c ? "expanded" : "collapsed"}; path=/; max-age=31536000; samesite=lax`;
    return !c;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "b") return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])")) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return [collapsed, toggle] as const;
}

/** One live-sync socket per signed-in tab: other people's changes show up without a refresh. */
function LiveSync() {
  useLiveSync(useMe().data?.id);
  return null;
}

function Chrome({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const openAdd = useOpenAdd();
  return (
    <>
      <Sidebar onAdd={openAdd} collapsed={collapsed} onToggle={onToggle} />
      <MobileNav onAdd={openAdd} />
      <Overlays />
      <Toaster />
      <LiveSync />
    </>
  );
}

export function AppShell({ children, collapsed: initial = false }: { children: ReactNode; collapsed?: boolean }) {
  const [collapsed, toggle] = useSidebar(initial);
  return (
    // data-app: dark mode applies only while this is on the page (globals.css :has([data-app])).
    <div data-app data-sidebar={collapsed ? "collapsed" : "expanded"} className="min-h-dvh transition-[padding] duration-200 ease-out md:pl-[72px] wide:pl-[248px]">
      <Suspense fallback={null}>
        <Chrome collapsed={collapsed} onToggle={toggle} />
      </Suspense>
      <main className="mx-auto w-full max-w-[1200px] px-5 pb-32 pt-6 md:px-8 md:pb-16 md:pt-10">
        <OfflineBanner />
        <Suspense fallback={<ListSkeleton rows={5} />}>{children}</Suspense>
      </main>
    </div>
  );
}

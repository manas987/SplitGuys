"use client";
// Desktop sidebar ≥lg, icon rail md, floating pill nav <md; overlays live here so every app page gets them.
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useQueryParams } from "../lib/useQueryParam";
import { useLiveSync, useMe } from "@repo/api-client/react";
import { MobileNav } from "./MobileNav";
import { OfflineBanner } from "./OfflineBanner";
import { SIDEBAR_COOKIE } from "./nav";
import { Overlays } from "./Overlays";
import { Sidebar } from "./Sidebar";
import { isApiError } from "@repo/api-client";
import { ErrorState, ListSkeleton } from "./States";
import { Toaster } from "./Toaster";

function useOpenAdd() {
  const pathname = usePathname();
  const { set } = useQueryParams(); // native history push: opens offline, and Back closes it
  return () => set({
    add: "1",
    groupId: /^\/groups\/([^/]+)$/.exec(pathname)?.[1],
    friendId: /^\/friends\/([^/]+)$/.exec(pathname)?.[1],
  });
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

/** Every page waits on "me": if it can't load (5xx, offline with no cache), say so with a retry instead of a skeleton forever. */
function MeGate({ children }: { children: ReactNode }) {
  const me = useMe();
  // A 401 is already on its way to /login.
  if (!me.data && me.error && !isApiError(me.error, "UNAUTHENTICATED")) return <ErrorState error={me.error} onRetry={() => void me.refetch()} />;
  return children;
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
        <Suspense fallback={<ListSkeleton rows={5} />}><MeGate>{children}</MeGate></Suspense>
      </main>
    </div>
  );
}

"use client";
// Desktop sidebar ≥lg, icon rail md, floating pill nav <md; overlays live here so every app page gets them.
import { Suspense, type ReactNode } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { MobileNav } from "./MobileNav";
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

function Chrome() {
  const openAdd = useOpenAdd();
  return (
    <>
      <Sidebar onAdd={openAdd} />
      <MobileNav onAdd={openAdd} />
      <Overlays />
      <Toaster />
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    // data-app: dark mode applies only while this is on the page (globals.css :has([data-app])).
    <div data-app className="min-h-dvh md:pl-[72px] lg:pl-[248px]">
      <Suspense fallback={null}>
        <Chrome />
      </Suspense>
      <main className="mx-auto w-full max-w-[1200px] px-5 pb-32 pt-6 md:px-8 md:pb-16 md:pt-10">
        <Suspense fallback={<ListSkeleton rows={5} />}>{children}</Suspense>
      </main>
    </div>
  );
}

import type { Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AppShell } from "../../components/AppShell";
import { SIDEBAR_COOKIE } from "../../components/nav";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F5F0" },
    { media: "(prefers-color-scheme: dark)", color: "#0C0C0B" },
  ],
};

export default async function AppLayout({ children }: { children: ReactNode }) {
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  return <AppShell collapsed={collapsed}>{children}</AppShell>;
}

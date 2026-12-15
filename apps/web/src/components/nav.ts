import { Activity, ChartColumn, LayoutDashboard, List, User, Users, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };
export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/groups", label: "Groups", icon: Users },
  { href: "/friends", label: "Friends", icon: User },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/spending", label: "Spending", icon: ChartColumn },
  { href: "/expenses", label: "All expenses", icon: List },
];
export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** Cookie holding the ≥lg sidebar state; read server-side in the (app) layout so first paint matches. */
export const SIDEBAR_COOKIE = "sg_sidebar";

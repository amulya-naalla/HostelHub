"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Home,
  UtensilsCrossed,
  CalendarCheck2,
  AlertCircle,
  Menu,
  Bell,
  LogOut,
  ShieldAlert,
  Wrench,
  Shirt,
  ClipboardList,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, ROLE_HOME, type Role } from "@/lib/constants";
import { ThemeToggle } from "./theme-toggle";
import { BroadcastBanner } from "./broadcast-banner";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  hostelName: string | null;
  messName: string | null;
}

const STUDENT_NAV = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/mess", label: "Mess", icon: UtensilsCrossed },
  { href: "/sports", label: "Book", icon: CalendarCheck2 },
  { href: "/complaints", label: "Complaints", icon: AlertCircle },
  { href: "/more", label: "More", icon: Menu },
];

function getStaffNav(role: Role) {
  switch (role) {
    case "WARDEN":
      return [
        { href: "/staff/warden", label: "Queue", icon: ClipboardList },
        { href: "/complaints", label: "Issues", icon: AlertCircle },
        { href: "/announcements", label: "Notices", icon: Bell },
        { href: "/safety", label: "Safety", icon: ShieldAlert },
        { href: "/forum", label: "Forum", icon: Menu },
      ];
    case "SECURITY":
      return [
        { href: "/staff/security", label: "Desk", icon: ShieldAlert },
        { href: "/staff/security/scan", label: "Scan", icon: CalendarCheck2 },
        { href: "/safety", label: "Safety", icon: AlertCircle },
        { href: "/announcements", label: "Notices", icon: Bell },
      ];
    case "MESS_STAFF":
      return [
        { href: "/staff/mess", label: "Mess", icon: UtensilsCrossed },
        { href: "/complaints", label: "Issues", icon: AlertCircle },
        { href: "/announcements", label: "Notices", icon: Bell },
      ];
    case "LAUNDRY_STAFF":
      return [
        { href: "/staff/laundry", label: "Laundry", icon: Shirt },
        { href: "/complaints", label: "Issues", icon: AlertCircle },
        { href: "/announcements", label: "Notices", icon: Bell },
      ];
    case "MAINTENANCE":
      return [
        { href: "/staff/maintenance", label: "Tickets", icon: Wrench },
        { href: "/complaints", label: "All Issues", icon: AlertCircle },
        { href: "/announcements", label: "Notices", icon: Bell },
      ];
    case "ADMIN":
      return [
        { href: "/staff/admin", label: "Admin", icon: Settings },
        { href: "/complaints", label: "Issues", icon: AlertCircle },
        { href: "/staff/warden", label: "Warden", icon: ClipboardList },
        { href: "/staff/security", label: "Security", icon: ShieldAlert },
        { href: "/more", label: "More", icon: Menu },
      ];
    default:
      return STUDENT_NAV;
  }
}

export function AppShell({
  user,
  children,
}: {
  user: ShellUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);

  const navItems = user.role === "STUDENT" ? STUDENT_NAV : getStaffNav(user.role);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch("/api/notifications?unreadOnly=true", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (active) setUnreadCount(data.unreadCount ?? 0);
      } catch {
        // ignore
      }
    };
    poll();
    const t = setInterval(poll, 10000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [pathname]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="no-print">
        <BroadcastBanner />
      </div>

      {/* Top Header */}
      <header className="no-print sticky top-0 z-30 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-3 sm:px-4">
          <Link href={ROLE_HOME[user.role]} className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground shadow-sm">
              H
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight">HostelHub</div>
              <div className="text-[11px] text-muted-foreground">
                {ROLE_LABELS[user.role]}
                {user.hostelName ? ` · ${user.hostelName}` : ""}
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-1.5">
            <Link
              href="/notifications"
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border bg-card hover:bg-accent"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
            <ThemeToggle />
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              className="flex h-9 w-9 items-center justify-center rounded-lg border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="pb-safe mx-auto w-full max-w-4xl px-3 py-4 sm:px-4">
        {children}
      </main>

      {/* Mobile-first Bottom Navigation */}
      <nav className="no-print fixed bottom-0 left-0 right-0 z-30 border-t bg-card/95 backdrop-blur">
        <div
          className="mx-auto grid max-w-4xl"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" &&
                item.href !== "/more" &&
                pathname.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className={cn("h-5 w-5", active && "stroke-[2.5]")} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

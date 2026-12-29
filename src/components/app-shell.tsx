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
  ShieldAlert,
  Wrench,
  Shirt,
  ClipboardList,
  Settings,
  Phone,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ROLE_HOME, type Role } from "@/lib/constants";
import { ThemeToggle } from "./theme-toggle";
import { BroadcastBanner } from "./broadcast-banner";
import { IosInstallTip } from "./ios-install-tip";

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
      ];
    case "SECURITY":
      return [
        { href: "/staff/security", label: "Desk", icon: ShieldAlert },
        { href: "/staff/security/scan", label: "Scan", icon: CalendarCheck2 },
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
        { href: "/complaints", label: "All issues", icon: AlertCircle },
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

function isNavActive(pathname: string, href: string) {
  if (pathname === href) return true;
  if (href === "/dashboard" || href === "/more") return false;
  return pathname.startsWith(href + "/");
}

/**
 * Role-wise page guard (PRD "Who sees what"): a dash means no page —
 * typing a hidden URL redirects to the role's home screen.
 */
const ROLE_ALLOWED_PREFIXES: Record<Role, string[]> = {
  STUDENT: [
    "/dashboard",
    "/mess",
    "/sports",
    "/complaints",
    "/laundry",
    "/outpass",
    "/safety",
    "/forum",
    "/announcements",
    "/notifications",
    "/more",
  ],
  WARDEN: [
    "/staff/warden",
    "/outpass",
    "/complaints",
    "/announcements",
    "/safety",
    "/notifications",
    "/more",
  ],
  SECURITY: [
    "/staff/security",
    "/safety",
    "/sports",
    "/announcements",
    "/notifications",
    "/more",
  ],
  MESS_STAFF: [
    "/staff/mess",
    "/complaints",
    "/announcements",
    "/notifications",
    "/more",
  ],
  LAUNDRY_STAFF: [
    "/staff/laundry",
    "/complaints",
    "/laundry",
    "/announcements",
    "/notifications",
    "/more",
  ],
  MAINTENANCE: [
    "/staff/maintenance",
    "/complaints",
    "/announcements",
    "/notifications",
    "/more",
  ],
  ADMIN: ["/"],
};

function RoleGuard({ role }: { role: Role }) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (role === "ADMIN") return; // admin can open every console page
    const allowed = ROLE_ALLOWED_PREFIXES[role] ?? [];
    const ok = allowed.some(
      (p) => pathname === p || pathname.startsWith(p + "/")
    );
    if (!ok) {
      router.replace(ROLE_HOME[role] ?? "/dashboard");
    }
  }, [pathname, role, router]);

  return null;
}

export function AppShell({
  user,
  demoMode = false,
  children,
}: {
  user: ShellUser;
  demoMode?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);

  const navItems = user.role === "STUDENT" ? STUDENT_NAV : getStaffNav(user.role);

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
        // ignore transient network errors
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
        <BroadcastBanner isStudent={user.role === "STUDENT"} />
        <IosInstallTip />
      </div>
      <RoleGuard role={user.role} />

      {/* Top Header (DESIGN.md section 6) */}
      <header className="no-print sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-[1440px] flex-nowrap items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-4 lg:px-12 lg:py-3.5">
          {/* Left: HostelHub wordmark only (no letter tile) */}
          <Link
            href={ROLE_HOME[user.role]}
            className="shrink-0 font-display text-[20px] font-bold leading-none tracking-[-0.02em] text-foreground focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber sm:text-[22px]"
          >
            HostelHub
          </Link>

          {/* Middle: Desktop navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 lg:flex"
          >
            {navItems.map((item) => {
              const active = isNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber",
                    active
                      ? "bg-raised font-semibold text-foreground"
                      : "font-medium text-muted-foreground hover:bg-raised/60 hover:text-foreground"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Compact icon actions (Parent's phone only for students in demo mode) */}
          <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
            {demoMode && user.role === "STUDENT" && (
              <a
                href="/demo/sms"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Parent's phone simulator"
                title="Parent's phone"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border-strong bg-transparent text-foreground transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
              >
                <Phone className="h-[18px] w-[18px]" aria-hidden="true" />
              </a>
            )}
            <Link
              href="/notifications"
              aria-label={unreadCount > 0 ? `Alerts (${unreadCount} unread)` : "Alerts"}
              title="Alerts"
              className={cn(
                "relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border-strong bg-transparent text-foreground transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber",
                pathname === "/notifications" && "bg-raised"
              )}
            >
              <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-[2px] bg-amber px-1 text-[11px] font-bold leading-none text-on-amber">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
            <ThemeToggle />
            <button
              type="button"
              onClick={logout}
              aria-label="Log out"
              title="Log out"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border-strong bg-transparent text-foreground transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="pb-safe mx-auto w-full max-w-[1440px] px-4 py-6 lg:px-12 lg:py-8">
        {children}
      </main>

      {/* Phone Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-background/95 backdrop-blur-sm lg:hidden"
      >
        <div
          className="mx-auto grid max-w-[1440px] px-1"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-xs transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-3px] focus-visible:outline-amber",
                  active
                    ? "font-semibold text-amber-text"
                    : "font-medium text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon
                  className={cn("h-5 w-5", active && "stroke-[2.25]")}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

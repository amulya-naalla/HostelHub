import Link from "next/link";
import {
  FileText,
  Shirt,
  Megaphone,
  MessageSquare,
  ShieldAlert,
  Smartphone,
  Settings,
  Users,
  ChevronRight,
} from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { DEMO_MODE, ROLE_LABELS } from "@/lib/constants";

export default async function MorePage() {
  const user = await requirePageUser();

  const links = [
    {
      href: "/outpass",
      label: "Outpass and QR pass",
      desc: "Request leave, parent OTP, safe arrival",
      icon: FileText,
    },
    {
      href: "/laundry",
      label: "Laundry",
      desc: "Schedule pickup, track stages, printable receipt",
      icon: Shirt,
    },
    {
      href: "/announcements",
      label: "Announcements",
      desc: "Pinned hostel, mess and campus notices",
      icon: Megaphone,
    },
    {
      href: "/forum",
      label: "Hostel forum",
      desc: "General, Help and Lost & Found chat",
      icon: MessageSquare,
    },
    {
      href: "/safety",
      label: "Safety center",
      desc: "SOS, trusted contacts, night requests, visitors and incidents",
      icon: ShieldAlert,
    },
  ];

  if (user.role === "ADMIN") {
    links.push(
      {
        href: "/staff/admin",
        label: "Admin console",
        desc: "Roster import, capacities, overrides and reset",
        icon: Settings,
      },
      {
        href: "/staff/mess",
        label: "Mess staff dashboard",
        desc: "Menus, headcounts and feedback",
        icon: Users,
      },
      {
        href: "/staff/laundry",
        label: "Laundry staff queue",
        desc: "Confirm counts and stage progress",
        icon: Shirt,
      }
    );
  }

  if (DEMO_MODE && user.role === "STUDENT") {
    links.push({
      href: "/demo/sms",
      label: "Parent SMS simulator",
      desc: "Inspect simulated OTP SMS messages",
      icon: Smartphone,
    });
  }

  return (
    <div className="space-y-8">
      {/* Page title + profile summary */}
      <div className="space-y-2 border-b border-border pb-6">
        <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground lg:text-[48px]">
          More
        </h1>
        <div className="space-y-0.5 pt-2">
          <p className="text-lg font-semibold text-foreground">{user.name}</p>
          <p className="text-sm text-muted-foreground">
            {ROLE_LABELS[user.role]}
            {user.rollNo ? `, ${user.rollNo}` : ""}
            {user.hostelName ? `, ${user.hostelName}` : ""}
            {user.roomNo ? `, Room ${user.roomNo}` : ""}
            {user.messName ? `, ${user.messName}` : ""}
          </p>
        </div>
      </div>

      {/* Plain rows with 1px dividers */}
      <div className="divide-y divide-border border-y border-border">
        {links.map((item) => {
          const Icon = item.icon;
          const isNewTab = item.href === "/demo/sms";
          const rowContent = (
            <>
              <Icon
                className="h-5 w-5 shrink-0 text-amber-text"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-foreground">
                  {item.label}
                </p>
                <p className="text-sm text-muted-foreground">{item.desc}</p>
              </div>
              <ChevronRight
                className="h-5 w-5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </>
          );

          if (isNewTab) {
            return (
              <a
                key={item.href}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[68px] items-center gap-4 px-2 py-4 transition-colors hover:bg-panel focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-3px] focus-visible:outline-amber"
              >
                {rowContent}
              </a>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-[68px] items-center gap-4 px-2 py-4 transition-colors hover:bg-panel focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-3px] focus-visible:outline-amber"
            >
              {rowContent}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

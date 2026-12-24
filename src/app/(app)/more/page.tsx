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
import { Card, CardContent } from "@/components/ui/card";
import { DEMO_MODE, ROLE_LABELS } from "@/lib/constants";

export default async function MorePage() {
  const user = await requirePageUser();

  const links = [
    { href: "/outpass", label: "Outpass & QR Pass", desc: "Request leave, parent OTP, safe arrival", icon: FileText },
    { href: "/laundry", label: "Laundry", desc: "Schedule pickup, track stages, receipt", icon: Shirt },
    { href: "/announcements", label: "Announcements", desc: "Pinned hostel, mess & campus notices", icon: Megaphone },
    { href: "/forum", label: "Hostel Forum", desc: "General, Help & Lost and Found chat", icon: MessageSquare },
    { href: "/safety", label: "Safety Center", desc: "SOS, trusted contacts, night requests, visitors, incidents", icon: ShieldAlert },
  ];

  if (user.role === "ADMIN") {
    links.push(
      { href: "/staff/admin", label: "Admin Console", desc: "Roster import, capacities, overrides, reset", icon: Settings },
      { href: "/staff/mess", label: "Mess Staff Dashboard", desc: "Menus, headcounts, feedback", icon: Users },
      { href: "/staff/laundry", label: "Laundry Staff Queue", desc: "Confirm counts, stage progress", icon: Shirt }
    );
  }

  if (DEMO_MODE) {
    links.push({
      href: "/demo/sms",
      label: "Parent SMS Simulator",
      desc: "Inspect simulated OTP SMS messages",
      icon: Smartphone,
    });
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex items-center justify-between p-4">
          <div>
            <p className="text-base font-bold">{user.name}</p>
            <p className="text-xs text-muted-foreground">
              {ROLE_LABELS[user.role]}
              {user.rollNo ? ` · ${user.rollNo}` : ""}
              {user.hostelName ? ` · ${user.hostelName}` : ""}
              {user.roomNo ? ` Room ${user.roomNo}` : ""}
            </p>
            {user.messName && (
              <p className="text-xs text-muted-foreground">Mess: {user.messName}</p>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {links.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className="block">
              <Card className="transition hover:border-primary/40 hover:bg-accent/30">
                <CardContent className="flex items-center gap-3 p-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{item.label}</p>
                    <p className="truncate text-xs text-muted-foreground">{item.desc}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

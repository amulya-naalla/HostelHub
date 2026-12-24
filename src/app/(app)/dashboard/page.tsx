import Link from "next/link";
import {
  UtensilsCrossed,
  FileText,
  Megaphone,
  AlertCircle,
  CalendarCheck2,
  Shirt,
  ChevronRight,
} from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getEmergencyNumbers } from "@/lib/settings";
import { getIstDateString, formatIstDateTime } from "@/lib/time";
import { MEAL_LABELS, ROLE_HOME, type MealType } from "@/lib/constants";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/states";
import { SosHoldButton } from "@/components/sos-button";

export default async function DashboardPage() {
  const user = await requirePageUser();
  if (user.role !== "STUDENT") {
    redirect(ROLE_HOME[user.role]);
  }

  const today = getIstDateString();
  const [menus, activeOutpass, announcements, emergency, openComplaintsCount] =
    await Promise.all([
      user.messId
        ? prisma.menuItem.findMany({
            where: { messId: user.messId, date: today },
            orderBy: { meal: "asc" },
          })
        : Promise.resolve([]),
      prisma.outpass.findFirst({
        where: {
          studentId: user.id,
          status: { in: ["AWAITING_PARENT", "PENDING_WARDEN", "APPROVED", "OUT"] },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.announcement.findMany({
        where: {
          OR: [
            { scope: "ALL" },
            ...(user.hostelId ? [{ scope: "HOSTEL", hostelId: user.hostelId }] : []),
            ...(user.messId ? [{ scope: "MESS", messId: user.messId }] : []),
          ],
        },
        include: { reads: { where: { userId: user.id } } },
        orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
        take: 3,
      }),
      getEmergencyNumbers(),
      prisma.complaint.count({
        where: {
          authorId: user.id,
          status: { in: ["REPORTED", "PENDING", "ONGOING", "REOPENED"] },
        },
      }),
    ]);

  const unreadAnns = announcements.filter((a) => a.reads.length === 0);
  const mealOrder: MealType[] = ["BREAKFAST", "LUNCH", "SNACKS", "DINNER"];
  const sortedMenus = mealOrder
    .map((m) => menus.find((x) => x.meal === m))
    .filter(Boolean);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">
          Hi, {user.name.split(" ")[0]}
        </h1>
        <p className="text-xs text-muted-foreground">
          {user.hostelName ?? "IIT Hyderabad"}
          {user.roomNo ? ` · Room ${user.roomNo}` : ""}
          {user.messName ? ` · ${user.messName}` : ""}
        </p>
      </div>

      {/* Emergency SOS always prominent */}
      <SosHoldButton emergencyPhone={emergency.national} />

      {/* Active Outpass / QR */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-primary" />
              Active Outpass
            </CardTitle>
            <Link href="/outpass" className="text-xs font-medium text-primary hover:underline">
              Manage
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {activeOutpass ? (
            <Link
              href={`/outpass/${activeOutpass.id}`}
              className="flex items-center justify-between rounded-lg border bg-primary/5 p-3 hover:border-primary/40"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <StatusBadge status={activeOutpass.status} />
                  <span className="text-sm font-semibold">{activeOutpass.destination}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Out: {formatIstDateTime(activeOutpass.outAt)} IST
                </p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          ) : (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>No active outpass right now.</span>
              <Link href="/outpass" className="font-semibold text-primary hover:underline">
                Request one →
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick actions */}
      <div className="grid grid-cols-3 gap-2">
        <Link href="/complaints">
          <Card className="h-full hover:border-primary/40">
            <CardContent className="flex flex-col items-center gap-1 p-3 text-center">
              <AlertCircle className="h-5 w-5 text-primary" />
              <span className="text-xs font-semibold">Complaints</span>
              <span className="text-[11px] text-muted-foreground">
                {openComplaintsCount} open
              </span>
            </CardContent>
          </Card>
        </Link>
        <Link href="/sports">
          <Card className="h-full hover:border-primary/40">
            <CardContent className="flex flex-col items-center gap-1 p-3 text-center">
              <CalendarCheck2 className="h-5 w-5 text-primary" />
              <span className="text-xs font-semibold">Book Sports</span>
              <span className="text-[11px] text-muted-foreground">Courts &amp; Gym</span>
            </CardContent>
          </Card>
        </Link>
        <Link href="/laundry">
          <Card className="h-full hover:border-primary/40">
            <CardContent className="flex flex-col items-center gap-1 p-3 text-center">
              <Shirt className="h-5 w-5 text-primary" />
              <span className="text-xs font-semibold">Laundry</span>
              <span className="text-[11px] text-muted-foreground">Pickup &amp; Track</span>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Today's Menu */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <UtensilsCrossed className="h-4 w-4 text-primary" />
              Today&apos;s Menu ({user.messName ?? "Mess"})
            </CardTitle>
            <Link href="/mess" className="text-xs font-medium text-primary hover:underline">
              Slots / Skip
            </Link>
          </div>
          <CardDescription>{today} · Changes lock at 9 PM IST prev day</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {sortedMenus.length === 0 ? (
            <p className="text-xs text-muted-foreground">Menu not posted for today yet.</p>
          ) : (
            sortedMenus.map((m) => (
              <div key={m!.id} className="rounded-lg bg-muted/60 px-3 py-2 text-xs">
                <span className="font-semibold">{MEAL_LABELS[m!.meal as MealType]}:</span>{" "}
                <span className="text-muted-foreground">{m!.items}</span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Unread Announcements */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="h-4 w-4 text-primary" />
              Announcements
              {unreadAnns.length > 0 && (
                <Badge variant="default">{unreadAnns.length} unread</Badge>
              )}
            </CardTitle>
            <Link href="/announcements" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {announcements.length === 0 ? (
            <p className="text-xs text-muted-foreground">No announcements right now.</p>
          ) : (
            announcements.map((a) => (
              <Link
                key={a.id}
                href="/announcements"
                className="block rounded-lg border p-2.5 text-xs hover:bg-accent/40"
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {a.reads.length === 0 && (
                    <span className="h-2 w-2 rounded-full bg-primary" />
                  )}
                  <span className="truncate">{a.title}</span>
                </div>
                <p className="mt-0.5 line-clamp-1 text-muted-foreground">{a.body}</p>
              </Link>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

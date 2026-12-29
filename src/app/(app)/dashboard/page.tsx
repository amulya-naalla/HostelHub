import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getEmergencyNumbers } from "@/lib/settings";
import {
  getIstDateString,
  formatIstDateTime,
  IST_TIMEZONE,
} from "@/lib/time";
import {
  MEAL_LABELS,
  ROLE_HOME,
  ROLE_LABELS,
  type MealType,
} from "@/lib/constants";
import { StatusBadge } from "@/components/ui/states";
import { Button } from "@/components/ui/button";
import { SosHoldButton } from "@/components/sos-button";

function getIstGreeting(now: Date = new Date()): string {
  const hourStr = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    hour12: false,
  }).format(now);
  const hour = Number(hourStr);
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatLongIstDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
}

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

  const unreadCount = announcements.filter((a) => a.reads.length === 0).length;
  const mealOrder: MealType[] = ["BREAKFAST", "LUNCH", "SNACKS", "DINNER"];
  const sortedMenus = mealOrder
    .map((m) => menus.find((x) => x.meal === m))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const firstName = user.name.split(" ")[0];
  const greeting = getIstGreeting();
  const dateLabel = formatLongIstDate();
  const metaParts = [
    ROLE_LABELS[user.role],
    user.hostelName,
    user.roomNo ? `Room ${user.roomNo}` : null,
    user.messName,
  ].filter(Boolean);

  return (
    <div className="space-y-10">
      {/* 190px dusk hostel image strip fading into the background */}
      <section className="relative -mx-4 -mt-6 h-[190px] overflow-hidden lg:-mx-12 lg:-mt-8">
        <img
          src="/landing/hero.webp"
          alt="Campus hostel facade at dusk"
          className="h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 px-4 pb-4 lg:px-12 lg:pb-5">
          <h1 className="font-display text-3xl font-bold leading-[1.08] tracking-[-0.02em] text-foreground sm:text-4xl lg:text-[48px]">
            {greeting}, {firstName}.
          </h1>
          <p className="mt-1 text-sm text-muted-foreground sm:text-base">
            {metaParts.join(", ")}
          </p>
        </div>
      </section>

      {/* Two columns on desktop (1.6 : 1, 48px gap); SOS right under greeting on phone */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.6fr_1fr] lg:items-start lg:gap-12">
        {/* Left column: Today's menu */}
        <section className="order-2 space-y-5 lg:order-1">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-foreground lg:text-[28px]">
                Today at {user.messName ?? "Mess"}
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">{dateLabel}</p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/mess">Change slots or skip</Link>
            </Button>
          </div>

          {sortedMenus.length === 0 ? (
            <div className="rounded-xl border border-border bg-panel p-5">
              <p className="text-base font-semibold text-foreground">
                No menu posted for today yet.
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Open Mess to check upcoming days or manage your meal slots.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border border-y border-border">
              {sortedMenus.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-6"
                >
                  <span className="w-28 shrink-0 text-base font-semibold text-foreground">
                    {MEAL_LABELS[m.meal as MealType]}
                  </span>
                  <p className="text-base leading-relaxed text-muted-foreground">
                    {m.items}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-lg border border-border-strong bg-panel px-4 py-3 text-sm font-medium text-amber-text">
            Changes to a day&apos;s meals close at 9 pm IST the day before.
          </div>
        </section>

        {/* Right column: SOS, Outpass panel (amber border), 3 link rows */}
        <aside className="order-1 space-y-5 lg:order-2">
          <SosHoldButton emergencyPhone={emergency.national} />

          {/* Outpass panel with amber border */}
          <div className="rounded-xl border border-amber-text/70 bg-panel p-5 dark:border-amber">
            {activeOutpass ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge status={activeOutpass.status} />
                  <Link
                    href="/outpass"
                    className="text-sm font-medium text-amber-text hover:underline"
                  >
                    Manage
                  </Link>
                </div>
                <div>
                  <p className="font-display text-xl font-bold text-foreground">
                    {activeOutpass.destination}
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Out: {formatIstDateTime(activeOutpass.outAt)} IST
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button asChild size="default">
                    <Link href={`/outpass/${activeOutpass.id}`}>
                      Open outpass
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="default">
                    <Link href="/outpass">Manage</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-foreground">
                    No active outpass
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Request one before you leave.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button asChild size="default">
                    <Link href="/outpass">Request outpass</Link>
                  </Button>
                  <Button asChild variant="outline" size="default">
                    <Link href="/outpass">Manage</Link>
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Three 64px link rows */}
          <div className="space-y-2.5">
            <Link
              href="/complaints"
              className="flex min-h-[64px] items-center justify-between gap-3 rounded-xl border border-border bg-panel px-5 transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              <span className="text-base font-semibold text-foreground">
                Complaints
              </span>
              <span className="text-sm font-semibold text-rust-text">
                {openComplaintsCount} open
              </span>
            </Link>

            <Link
              href="/sports"
              className="flex min-h-[64px] items-center justify-between gap-3 rounded-xl border border-border bg-panel px-5 transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              <span className="text-base font-semibold text-foreground">
                Book sports
              </span>
              <span className="text-sm text-muted-foreground">
                Courts and gym
              </span>
            </Link>

            <Link
              href="/laundry"
              className="flex min-h-[64px] items-center justify-between gap-3 rounded-xl border border-border bg-panel px-5 transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              <span className="text-base font-semibold text-foreground">
                Laundry
              </span>
              <span className="text-sm text-muted-foreground">
                Pickup and tracking
              </span>
            </Link>
          </div>
        </aside>
      </div>

      {/* Existing Announcements preview preserved cleanly below */}
      <section className="space-y-4 border-t border-border pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-foreground">
              Announcements
            </h2>
            {unreadCount > 0 && (
              <span className="text-sm font-semibold text-amber-text">
                {unreadCount} unread
              </span>
            )}
          </div>
          <Link
            href="/announcements"
            className="text-sm font-semibold text-amber-text hover:underline"
          >
            View all
          </Link>
        </div>

        {announcements.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No announcements right now. Check back later for hostel and mess notices.
          </p>
        ) : (
          <div className="divide-y divide-border border-y border-border">
            {announcements.map((a) => {
              const unread = a.reads.length === 0;
              return (
                <Link
                  key={a.id}
                  href="/announcements"
                  className="flex min-h-[64px] items-center justify-between gap-4 py-3.5 transition-colors hover:bg-panel/60 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-3px] focus-visible:outline-amber"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {unread ? (
                      <span
                        aria-label="Unread"
                        className="mt-1.5 h-3.5 w-2.5 shrink-0 rounded-[2px] border border-amber-text bg-amber dark:border-transparent"
                      />
                    ) : (
                      <span aria-hidden="true" className="mt-1.5 h-3.5 w-2.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`truncate text-base text-foreground ${
                          unread ? "font-bold" : "font-medium"
                        }`}
                      >
                        {a.title}
                      </p>
                      <p className="truncate text-sm text-muted-foreground">
                        {a.body}
                      </p>
                    </div>
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

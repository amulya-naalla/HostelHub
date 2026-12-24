import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { getIstDateString } from "@/lib/time";
import { runScheduledChecks } from "@/lib/rules";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    await runScheduledChecks();

    const date = req.nextUrl.searchParams.get("date") || getIstDateString();
    const facilities = await prisma.facility.findMany({
      include: { units: { where: { active: true }, orderBy: { name: "asc" } } },
      orderBy: { name: "asc" },
    });

    const unitIds = facilities.flatMap((f) => f.units.map((u) => u.id));
    const slots = await prisma.slot.findMany({
      where: { kind: "SPORT", date, resourceId: { in: unitIds } },
      orderBy: [{ startsAt: "asc" }],
    });

    const myBookings = await prisma.booking.findMany({
      where: {
        studentId: user.id,
        slot: { kind: "SPORT" },
      },
      include: { slot: true },
      orderBy: { createdAt: "desc" },
      take: 25,
    });

    const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const noShowCount30 = await prisma.noShow.count({
      where: { studentId: user.id, waivedAt: null, at: { gte: since30 } },
    });

    const isAdmin = user.role === "ADMIN";

    return NextResponse.json({
      date,
      sportsBlockedUntil: user.sportsBlockedUntil,
      noShowCount30,
      facilities: facilities.map((f) => ({
        id: f.id,
        name: f.name,
        sport: f.sport,
        type: f.type,
        capacityPerUnit: f.capacityPerUnit,
        units: f.units.map((u) => ({
          id: u.id,
          name: u.name,
          slots: slots
            .filter((s) => s.resourceId === u.id)
            .map((s) => ({
              id: s.id,
              label: s.label,
              startsAt: s.startsAt,
              endsAt: s.endsAt,
              capacity: s.capacity,
              bookedCount: s.bookedCount,
              remaining: Math.max(0, s.capacity - s.bookedCount),
              blocked: s.blocked,
              blockReason: s.blockReason,
              // Only show venue check-in code to admin/staff; students read it at venue
              checkInCode: isAdmin || user.role === "SECURITY" ? s.checkInCode : undefined,
              myBookingId:
                myBookings.find((b) => b.slotId === s.id && ["BOOKED", "CHECKED_IN"].includes(b.status))
                  ?.id ?? null,
            })),
        })),
      })),
      myBookings: myBookings.map((b) => ({
        id: b.id,
        slotId: b.slotId,
        label: b.slot.label,
        date: b.slot.date,
        startsAt: b.slot.startsAt,
        endsAt: b.slot.endsAt,
        status: b.status,
        checkedInAt: b.checkedInAt,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

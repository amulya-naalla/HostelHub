import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import {
  getIstDateString,
  getIstMonthString,
  addDaysToDateString,
  istToUtc,
  isPastMessCutoff,
} from "@/lib/time";
import { getNumberSetting } from "@/lib/settings";
import { MEAL_TYPES, MEAL_START_HOURS_IST } from "@/lib/constants";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const today = getIstDateString();
    const date = req.nextUrl.searchParams.get("date") || today;
    const cutoffHour = await getNumberSetting("mess_cutoff_hour_ist", 21);

    const messes = await prisma.mess.findMany({ orderBy: { name: "asc" } });
    const activeMessId =
      req.nextUrl.searchParams.get("messId") || user.messId || messes[0]?.id;

    if (!activeMessId) {
      return NextResponse.json({ messes: [], meals: [], pauses: [], monthlySlots: [] });
    }

    const [menus, slots, skips, bookings, feedbacks, pauses] = await Promise.all([
      prisma.menuItem.findMany({ where: { messId: activeMessId, date } }),
      prisma.slot.findMany({
        where: { kind: "MEAL", date, resourceId: { startsWith: `${activeMessId}:` } },
        orderBy: { startsAt: "asc" },
      }),
      prisma.mealSkip.findMany({ where: { studentId: user.id, date } }),
      prisma.booking.findMany({
        where: {
          studentId: user.id,
          status: "BOOKED",
          slot: { kind: "MEAL", date },
        },
        include: { slot: true },
      }),
      prisma.mealFeedback.findMany({ where: { studentId: user.id, date } }),
      prisma.mealPause.findMany({
        where: { studentId: user.id },
        orderBy: { startDate: "desc" },
        take: 10,
      }),
    ]);

    const isPausedToday = pauses.some((p) => p.startDate <= date && p.endDate >= date);
    const locked = isPastMessCutoff(date, cutoffHour);
    const now = new Date();

    const meals = MEAL_TYPES.map((meal) => {
      const menu = menus.find((m) => m.meal === meal);
      const mealSlots = slots.filter((s) => s.resourceId === `${activeMessId}:${meal}`);
      const booking = bookings.find((b) => b.slot.resourceId.endsWith(`:${meal}`));
      const skipped = skips.some((s) => s.meal === meal);
      const feedback = feedbacks.find((f) => f.meal === meal) ?? null;
      const startCfg = MEAL_START_HOURS_IST[meal];
      const mealStartUtc = istToUtc(date, startCfg.hour, startCfg.minute);
      const started = now.getTime() >= mealStartUtc.getTime();

      return {
        meal,
        windowLabel: startCfg.label,
        items: menu?.items ?? "Menu not posted yet",
        slots: mealSlots.map((s) => ({
          id: s.id,
          label: s.label,
          capacity: s.capacity,
          bookedCount: s.bookedCount,
          remaining: Math.max(0, s.capacity - s.bookedCount),
          blocked: s.blocked,
        })),
        selectedSlotId: booking?.slotId ?? null,
        selectedBookingId: booking?.id ?? null,
        skipped,
        paused: isPausedToday,
        locked,
        started,
        canGiveFeedback: started && !skipped && !isPausedToday && !feedback,
        feedback,
      };
    });

    // Monthly mess selection slots (current & next month)
    const currentMonth = getIstMonthString();
    const nextMonth = addDaysToDateString(today, 32).slice(0, 7);
    const monthlySlots = await prisma.slot.findMany({
      where: { kind: "MESS_MONTHLY", date: { in: [currentMonth, nextMonth] } },
      orderBy: [{ date: "asc" }, { label: "asc" }],
    });
    const myMonthlyBookings = await prisma.booking.findMany({
      where: {
        studentId: user.id,
        status: "BOOKED",
        slot: { kind: "MESS_MONTHLY", date: { in: [currentMonth, nextMonth] } },
      },
      include: { slot: true },
    });

    return NextResponse.json({
      date,
      today,
      cutoffHour,
      locked,
      isPausedToday,
      activeMessId,
      myMessId: user.messId,
      messes,
      meals,
      pauses,
      monthlySlots: monthlySlots.map((s) => ({
        id: s.id,
        messId: s.resourceId,
        label: s.label,
        month: s.date,
        capacity: s.capacity,
        bookedCount: s.bookedCount,
        remaining: Math.max(0, s.capacity - s.bookedCount),
        selected: myMonthlyBookings.some((b) => b.slotId === s.id),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

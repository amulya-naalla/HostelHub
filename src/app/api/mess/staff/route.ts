import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { MEAL_TYPES } from "@/lib/constants";
import { getIstDateString } from "@/lib/time";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiRole(["MESS_STAFF", "ADMIN"]);
    const date = req.nextUrl.searchParams.get("date") || getIstDateString();
    const messes = await prisma.mess.findMany({ orderBy: { name: "asc" } });
    const messId = req.nextUrl.searchParams.get("messId") || user.messId || messes[0]?.id;

    if (!messId) {
      return NextResponse.json({ messes: [], summary: [], feedbacks: [] });
    }

    const students = await prisma.user.findMany({
      where: { role: "STUDENT", messId, isActive: true },
      select: { id: true },
    });
    const studentIds = students.map((s) => s.id);
    const totalStudents = studentIds.length;

    const [pauses, skips, slots, menus, feedbacks] = await Promise.all([
      prisma.mealPause.findMany({
        where: {
          studentId: { in: studentIds },
          startDate: { lte: date },
          endDate: { gte: date },
        },
        select: { studentId: true },
      }),
      prisma.mealSkip.findMany({
        where: { studentId: { in: studentIds }, date },
      }),
      prisma.slot.findMany({
        where: { kind: "MEAL", date, resourceId: { startsWith: `${messId}:` } },
        orderBy: { startsAt: "asc" },
      }),
      prisma.menuItem.findMany({ where: { messId, date } }),
      prisma.mealFeedback.findMany({
        where: { messId, date },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const pausedSet = new Set(pauses.map((p) => p.studentId));
    const pausedCount = pausedSet.size;

    const summary = MEAL_TYPES.map((meal) => {
      const mealSkips = skips.filter(
        (s) => s.meal === meal && !pausedSet.has(s.studentId)
      );
      const mealSlots = slots.filter((s) => s.resourceId === `${messId}:${meal}`);
      const slottedCount = mealSlots.reduce((acc, s) => acc + s.bookedCount, 0);
      const expectedEating = Math.max(0, totalStudents - pausedCount - mealSkips.length);
      const noSlotChosen = Math.max(0, expectedEating - slottedCount);
      const mealFeedbacks = feedbacks.filter((f) => f.meal === meal);
      const avgRating =
        mealFeedbacks.length > 0
          ? Number(
              (
                mealFeedbacks.reduce((acc, f) => acc + f.rating, 0) /
                mealFeedbacks.length
              ).toFixed(1)
            )
          : null;

      return {
        meal,
        menuItems: menus.find((m) => m.meal === meal)?.items ?? "",
        totalStudents,
        pausedCount,
        skippedCount: mealSkips.length,
        expectedEating,
        slottedCount,
        noSlotChosen,
        avgRating,
        feedbackCount: mealFeedbacks.length,
        suggestions: mealFeedbacks
          .filter((f) => f.suggestion)
          .map((f) => ({ id: f.id, rating: f.rating, suggestion: f.suggestion })),
        slots: mealSlots.map((s) => ({
          id: s.id,
          label: s.label,
          bookedCount: s.bookedCount,
          capacity: s.capacity,
        })),
      };
    });

    return NextResponse.json({ date, messId, messes, summary });
  } catch (err) {
    return handleApiError(err);
  }
}

const menuSchema = z.object({
  messId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  meal: z.enum(MEAL_TYPES),
  items: z.string().trim().min(2).max(1000),
});

export async function PUT(req: NextRequest) {
  try {
    await requireApiRole(["MESS_STAFF", "ADMIN"]);
    const body = menuSchema.parse(await req.json());
    const mess = await prisma.mess.findUnique({ where: { id: body.messId } });
    if (!mess) throw new AppError(404, "Mess not found");

    const row = await prisma.menuItem.upsert({
      where: {
        messId_date_meal: { messId: body.messId, date: body.date, meal: body.meal },
      },
      update: { items: body.items },
      create: {
        messId: body.messId,
        date: body.date,
        meal: body.meal,
        items: body.items,
      },
    });
    return NextResponse.json({ ok: true, menuItem: row });
  } catch (err) {
    return handleApiError(err);
  }
}

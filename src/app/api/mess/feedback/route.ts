import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { MEAL_TYPES, MEAL_START_HOURS_IST } from "@/lib/constants";
import { istToUtc } from "@/lib/time";

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  meal: z.enum(MEAL_TYPES),
  rating: z.number().int().min(1).max(5),
  suggestion: z.string().max(400).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    if (!user.messId) {
      throw new AppError(400, "No mess assigned to your account");
    }
    const body = schema.parse(await req.json());

    const startCfg = MEAL_START_HOURS_IST[body.meal];
    const mealStartUtc = istToUtc(body.date, startCfg.hour, startCfg.minute);
    if (Date.now() < mealStartUtc.getTime()) {
      throw new AppError(400, "Feedback can only be submitted after the meal has started");
    }

    const [skipped, paused, existing] = await Promise.all([
      prisma.mealSkip.findUnique({
        where: {
          studentId_date_meal: { studentId: user.id, date: body.date, meal: body.meal },
        },
      }),
      prisma.mealPause.findFirst({
        where: {
          studentId: user.id,
          startDate: { lte: body.date },
          endDate: { gte: body.date },
        },
      }),
      prisma.mealFeedback.findUnique({
        where: {
          studentId_date_meal: { studentId: user.id, date: body.date, meal: body.meal },
        },
      }),
    ]);

    if (skipped) throw new AppError(400, "Cannot rate a skipped meal");
    if (paused) throw new AppError(400, "Cannot rate a paused meal");
    if (existing) throw new AppError(409, "You already submitted feedback for this meal");

    const fb = await prisma.mealFeedback.create({
      data: {
        studentId: user.id,
        messId: user.messId,
        date: body.date,
        meal: body.meal,
        rating: body.rating,
        suggestion: body.suggestion?.trim() || null,
      },
    });

    return NextResponse.json({ ok: true, feedback: fb }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

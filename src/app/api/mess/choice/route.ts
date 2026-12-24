import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { MEAL_TYPES } from "@/lib/constants";
import { addDaysToDateString, getIstDateString, isPastMessCutoff } from "@/lib/time";
import { getNumberSetting } from "@/lib/settings";
import { releaseBooking, reserve, switchBooking } from "@/lib/engines/reserve";

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("pickSlot"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    meal: z.enum(MEAL_TYPES),
    slotId: z.string().min(1),
  }),
  z.object({
    action: z.literal("skip"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    meal: z.enum(MEAL_TYPES),
  }),
  z.object({
    action: z.literal("unskip"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    meal: z.enum(MEAL_TYPES),
  }),
  z.object({
    action: z.literal("copyWeek"),
    sourceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
  z.object({
    action: z.literal("pause"),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    reason: z.string().max(200).optional(),
  }),
  z.object({
    action: z.literal("deletePause"),
    id: z.string().min(1),
  }),
  z.object({
    action: z.literal("selectMonthlyMess"),
    slotId: z.string().min(1),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const body = actionSchema.parse(await req.json());
    const cutoffHour = await getNumberSetting("mess_cutoff_hour_ist", 21);

    const assertBeforeCutoff = (dateStr: string) => {
      if (isPastMessCutoff(dateStr, cutoffHour)) {
        throw new AppError(
          400,
          `Changes for ${dateStr} locked at ${cutoffHour}:00 IST the previous day.`
        );
      }
    };

    switch (body.action) {
      case "pickSlot": {
        assertBeforeCutoff(body.date);
        const slot = await prisma.slot.findUnique({ where: { id: body.slotId } });
        if (!slot || slot.kind !== "MEAL" || slot.date !== body.date) {
          throw new AppError(404, "Meal slot not found");
        }
        const exclusiveKey = `meal:${user.id}:${body.date}:${body.meal}`;

        // Remove any skip for this meal
        await prisma.mealSkip.deleteMany({
          where: { studentId: user.id, date: body.date, meal: body.meal },
        });

        const existing = await prisma.booking.findUnique({
          where: { exclusiveKey },
        });
        if (existing) {
          if (existing.slotId === body.slotId) {
            return NextResponse.json({ ok: true, booking: existing });
          }
          const updated = await switchBooking(
            existing.id,
            body.slotId,
            user.id,
            exclusiveKey,
            { meal: body.meal, date: body.date }
          );
          return NextResponse.json({ ok: true, booking: updated });
        }

        const booking = await reserve(body.slotId, user.id, exclusiveKey, {
          meta: { meal: body.meal, date: body.date },
        });
        return NextResponse.json({ ok: true, booking });
      }

      case "skip": {
        assertBeforeCutoff(body.date);
        const exclusiveKey = `meal:${user.id}:${body.date}:${body.meal}`;
        const existingBooking = await prisma.booking.findUnique({
          where: { exclusiveKey },
        });
        if (existingBooking) {
          await releaseBooking(existingBooking.id, "CANCELLED");
        }
        await prisma.mealSkip.upsert({
          where: {
            studentId_date_meal: { studentId: user.id, date: body.date, meal: body.meal },
          },
          update: {},
          create: { studentId: user.id, date: body.date, meal: body.meal },
        });
        return NextResponse.json({ ok: true, skipped: true });
      }

      case "unskip": {
        assertBeforeCutoff(body.date);
        await prisma.mealSkip.deleteMany({
          where: { studentId: user.id, date: body.date, meal: body.meal },
        });
        return NextResponse.json({ ok: true, skipped: false });
      }

      case "copyWeek": {
        const skips = await prisma.mealSkip.findMany({
          where: { studentId: user.id, date: body.sourceDate },
        });
        const bookings = await prisma.booking.findMany({
          where: {
            studentId: user.id,
            status: "BOOKED",
            slot: { kind: "MEAL", date: body.sourceDate },
          },
          include: { slot: true },
        });

        let applied = 0;
        let skippedLocked = 0;

        for (let i = 1; i <= 6; i++) {
          const targetDate = addDaysToDateString(body.sourceDate, i);
          if (isPastMessCutoff(targetDate, cutoffHour)) {
            skippedLocked++;
            continue;
          }
          for (const s of skips) {
            const key = `meal:${user.id}:${targetDate}:${s.meal}`;
            const old = await prisma.booking.findUnique({ where: { exclusiveKey: key } });
            if (old) await releaseBooking(old.id, "CANCELLED");
            await prisma.mealSkip.upsert({
              where: {
                studentId_date_meal: { studentId: user.id, date: targetDate, meal: s.meal },
              },
              update: {},
              create: { studentId: user.id, date: targetDate, meal: s.meal },
            });
            applied++;
          }
          for (const b of bookings) {
            const meal = b.slot.resourceId.split(":")[1];
            const targetSlot = await prisma.slot.findFirst({
              where: {
                kind: "MEAL",
                resourceId: b.slot.resourceId,
                date: targetDate,
                label: b.slot.label,
              },
            });
            if (!targetSlot) continue;
            const key = `meal:${user.id}:${targetDate}:${meal}`;
            try {
              await prisma.mealSkip.deleteMany({
                where: { studentId: user.id, date: targetDate, meal },
              });
              const old = await prisma.booking.findUnique({ where: { exclusiveKey: key } });
              if (old && old.slotId !== targetSlot.id) {
                await switchBooking(old.id, targetSlot.id, user.id, key, { meal, date: targetDate });
              } else if (!old) {
                await reserve(targetSlot.id, user.id, key, { meta: { meal, date: targetDate } });
              }
              applied++;
            } catch {
              // Target slot full — skip gracefully
            }
          }
        }
        return NextResponse.json({ ok: true, applied, skippedLocked });
      }

      case "pause": {
        if (body.endDate < body.startDate) {
          throw new AppError(400, "End date must be on or after start date");
        }
        const today = getIstDateString();
        if (body.startDate < today) {
          throw new AppError(400, "Pause start date cannot be in the past");
        }
        const pause = await prisma.mealPause.create({
          data: {
            studentId: user.id,
            startDate: body.startDate,
            endDate: body.endDate,
            reason: body.reason?.trim() || null,
          },
        });
        return NextResponse.json({ ok: true, pause }, { status: 201 });
      }

      case "deletePause": {
        const existing = await prisma.mealPause.findUnique({ where: { id: body.id } });
        if (!existing) throw new AppError(404, "Pause record not found");
        if (existing.studentId !== user.id && user.role !== "ADMIN") {
          throw new AppError(403, "Forbidden");
        }
        await prisma.mealPause.delete({ where: { id: body.id } });
        return NextResponse.json({ ok: true });
      }

      case "selectMonthlyMess": {
        if (user.role !== "STUDENT") {
          throw new AppError(403, "Only students can select a monthly mess");
        }
        const slot = await prisma.slot.findUnique({ where: { id: body.slotId } });
        if (!slot || slot.kind !== "MESS_MONTHLY" || !slot.date) {
          throw new AppError(404, "Monthly mess slot not found");
        }
        const exclusiveKey = `mess:${user.id}:${slot.date}`;
        const existing = await prisma.booking.findUnique({ where: { exclusiveKey } });
        let booking;
        if (existing) {
          if (existing.slotId === body.slotId) {
            return NextResponse.json({ ok: true, booking: existing });
          }
          booking = await switchBooking(
            existing.id,
            body.slotId,
            user.id,
            exclusiveKey,
            { month: slot.date, messId: slot.resourceId }
          );
        } else {
          booking = await reserve(body.slotId, user.id, exclusiveKey, {
            meta: { month: slot.date, messId: slot.resourceId },
          });
        }
        await prisma.user.update({
          where: { id: user.id },
          data: { messId: slot.resourceId },
        });
        return NextResponse.json({ ok: true, booking });
      }
    }
  } catch (err) {
    return handleApiError(err);
  }
}

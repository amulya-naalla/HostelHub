import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { reserve } from "@/lib/engines/reserve";
import { getNumberSetting } from "@/lib/settings";
import { addDaysToDateString, getIstDateString } from "@/lib/time";

const schema = z.object({
  slotId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    if (user.sportsBlockedUntil && user.sportsBlockedUntil.getTime() > Date.now()) {
      throw new AppError(
        403,
        "Sports booking is temporarily blocked due to 3 no-shows in the last 30 days."
      );
    }

    const body = schema.parse(await req.json());
    const slot = await prisma.slot.findUnique({ where: { id: body.slotId } });
    if (!slot || slot.kind !== "SPORT") {
      throw new AppError(404, "Sports slot not found");
    }

    const now = new Date();
    if (slot.endsAt.getTime() <= now.getTime()) {
      throw new AppError(400, "This slot has already ended");
    }

    const daysAhead = await getNumberSetting("sports_booking_days_ahead", 3);
    const maxDate = addDaysToDateString(getIstDateString(now), daysAhead);
    if (slot.date && slot.date > maxDate) {
      throw new AppError(400, `Slots can only be booked up to ${daysAhead} days ahead`);
    }

    const maxUpcoming = await getNumberSetting("sports_max_upcoming", 2);
    const upcomingCount = await prisma.booking.count({
      where: {
        studentId: user.id,
        status: { in: ["BOOKED", "CHECKED_IN"] },
        slot: { kind: "SPORT", endsAt: { gt: now } },
      },
    });
    if (upcomingCount >= maxUpcoming) {
      throw new AppError(
        409,
        `You already have ${maxUpcoming} upcoming sports bookings (maximum allowed).`
      );
    }

    const exclusiveKey = `sport:${user.id}:${slot.startsAt.toISOString()}`;
    const booking = await reserve(slot.id, user.id, exclusiveKey, {
      meta: { label: slot.label, date: slot.date },
    });

    return NextResponse.json({ ok: true, booking }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

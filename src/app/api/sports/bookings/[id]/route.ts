import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { releaseBooking } from "@/lib/engines/reserve";

const schema = z.object({
  action: z.enum(["cancel", "checkIn"]),
  code: z.string().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const body = schema.parse(await req.json());

    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { slot: true },
    });
    if (!booking) throw new AppError(404, "Booking not found");
    if (booking.studentId !== user.id && user.role !== "ADMIN") {
      throw new AppError(403, "Forbidden");
    }

    const now = new Date();

    if (body.action === "cancel") {
      const cancelDeadline = new Date(booking.slot.startsAt.getTime() - 60 * 60 * 1000);
      if (user.role !== "ADMIN" && now.getTime() > cancelDeadline.getTime()) {
        throw new AppError(400, "Bookings can only be cancelled up to 1 hour before start time");
      }
      await releaseBooking(id, "CANCELLED");
      return NextResponse.json({ ok: true, status: "CANCELLED" });
    }

    // Check-in with venue code within 15 minutes of start
    if (booking.status !== "BOOKED") {
      throw new AppError(409, `Cannot check in from status ${booking.status}`);
    }
    const earliest = new Date(booking.slot.startsAt.getTime() - 15 * 60 * 1000);
    const latest = new Date(booking.slot.startsAt.getTime() + 15 * 60 * 1000);
    if (now.getTime() < earliest.getTime() || now.getTime() > latest.getTime()) {
      throw new AppError(400, "Check-in is open from 15 min before until 15 min after start time");
    }
    if (!body.code || body.code.trim().toUpperCase() !== (booking.slot.checkInCode || "").toUpperCase()) {
      throw new AppError(400, "Invalid venue check-in code");
    }

    await prisma.booking.update({
      where: { id },
      data: { status: "CHECKED_IN", checkedInAt: now },
    });
    return NextResponse.json({ ok: true, status: "CHECKED_IN" });
  } catch (err) {
    return handleApiError(err);
  }
}

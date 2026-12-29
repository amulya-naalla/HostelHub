import { type Prisma, type PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";

type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Shared reservation engine (Section 4.2).
 * Atomically checks slot capacity, increments bookedCount, and inserts a Booking
 * with a unique nullable exclusiveKey. Any failure rolls back both operations.
 */
export async function reserve(
  slotId: string,
  studentId: string,
  exclusiveKey: string | null,
  options?: {
    meta?: Record<string, unknown>;
    tx?: Prisma.TransactionClient;
  }
) {
  const run = async (tx: DbClient) => {
    const slot = await tx.slot.findUnique({ where: { id: slotId } });
    if (!slot) {
      throw new AppError(404, "Slot not found");
    }
    if (slot.blocked) {
      throw new AppError(
        409,
        slot.blockReason ? `Slot blocked: ${slot.blockReason}` : "This slot is blocked"
      );
    }

    // Atomic conditional increment — prevents overselling under parallel load
    const updated = await tx.$executeRaw`
      UPDATE "Slot"
      SET "bookedCount" = "bookedCount" + 1
      WHERE "id" = ${slotId}
        AND "blocked" = false
        AND "bookedCount" < "capacity"
    `;

    if (Number(updated) === 0) {
      throw new AppError(409, "This slot is full", "SLOT_FULL");
    }

    try {
      const booking = await tx.booking.create({
        data: {
          slotId,
          studentId,
          status: "BOOKED",
          exclusiveKey,
          metaJson: options?.meta ? JSON.stringify(options.meta) : null,
        },
        include: { slot: true },
      });
      return booking;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      const message = String((err as { message?: string })?.message ?? "");
      if (
        code === "P2002" ||
        message.includes("UNIQUE constraint failed") ||
        message.includes("duplicate key value")
      ) {
        throw new AppError(
          409,
          "You already have a booking for this time or period",
          "EXCLUSIVE_KEY_CONFLICT"
        );
      }
      throw err;
    }
  };

  if (options?.tx) {
    return run(options.tx);
  }
  return prisma.$transaction(run);
}

/**
 * Releases a booking: sets status (default CANCELLED), clears exclusiveKey to NULL,
 * and atomically decrements Slot.bookedCount (never below 0).
 */
export async function releaseBooking(
  bookingId: string,
  newStatus: "CANCELLED" | "NO_SHOW" | "BLOCKED_CANCELLED" = "CANCELLED",
  options?: { tx?: Prisma.TransactionClient }
) {
  const run = async (tx: DbClient) => {
    const existing = await tx.booking.findUnique({ where: { id: bookingId } });
    if (!existing) {
      throw new AppError(404, "Booking not found");
    }
    if (existing.status !== "BOOKED") {
      throw new AppError(409, `Booking cannot be released from status ${existing.status}`);
    }

    const updated = await tx.booking.updateMany({
      where: { id: bookingId, status: "BOOKED" },
      data: {
        status: newStatus,
        exclusiveKey: null,
      },
    });

    if (updated.count === 0) {
      throw new AppError(409, "Booking was already modified");
    }

    await tx.$executeRaw`
      UPDATE "Slot"
      SET "bookedCount" = CASE WHEN "bookedCount" > 0 THEN "bookedCount" - 1 ELSE 0 END
      WHERE "id" = ${existing.slotId}
    `;

    return tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: { slot: true },
    });
  };

  if (options?.tx) {
    return run(options.tx);
  }
  return prisma.$transaction(run);
}

/**
 * Atomically releases an old booking and reserves a new slot in the same transaction.
 */
export async function switchBooking(
  oldBookingId: string,
  newSlotId: string,
  studentId: string,
  exclusiveKey: string | null,
  meta?: Record<string, unknown>
) {
  return prisma.$transaction(async (tx) => {
    await releaseBooking(oldBookingId, "CANCELLED", { tx });
    return reserve(newSlotId, studentId, exclusiveKey, { meta, tx });
  });
}

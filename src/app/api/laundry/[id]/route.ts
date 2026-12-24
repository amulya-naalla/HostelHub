import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { transition } from "@/lib/engines/transition";
import { notify } from "@/lib/engines/notify";
import { safeJsonParse } from "@/lib/utils";

/** Computes the applicable ordered pipeline stages based on selected services */
function getApplicableStages(services: string[]): string[] {
  const stages: string[] = ["PLACED", "CONFIRMED", "PICKED_UP"];
  if (services.includes("washing") || services.includes("dry_cleaning")) {
    stages.push("WASHING");
  }
  if (services.includes("drying") || services.includes("washing")) {
    stages.push("DRYING");
  }
  if (services.includes("ironing") || services.includes("steam_pressing")) {
    stages.push("IRONING");
  }
  stages.push("QUALITY_CHECK", "OUT_FOR_DELIVERY", "DELIVERED");
  return stages;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const o = await prisma.laundryOrder.findUnique({
      where: { id },
      include: {
        items: true,
        rating: true,
        student: { select: { id: true, name: true, roomNo: true, rollNo: true } },
        hostel: { select: { name: true } },
        pickupSlot: { select: { label: true, date: true } },
        deliverySlot: { select: { label: true, date: true } },
      },
    });
    if (!o) throw new AppError(404, "Order not found");
    if (user.role === "STUDENT" && o.studentId !== user.id) {
      throw new AppError(403, "Access denied");
    }
    if (!["STUDENT", "LAUNDRY_STAFF", "ADMIN"].includes(user.role)) {
      throw new AppError(403, "Forbidden");
    }

    const events = await prisma.statusEvent.findMany({
      where: { entityType: "laundry", entityId: id },
      include: { actor: { select: { name: true, role: true } } },
      orderBy: { at: "asc" },
    });

    const services = safeJsonParse<string[]>(o.servicesJson, []);
    const treatments = safeJsonParse<string[]>(o.treatmentsJson, []);

    return NextResponse.json({
      order: {
        id: o.id,
        orderCode: o.orderCode,
        status: o.status,
        studentId: o.studentId,
        studentName: o.student.name,
        rollNo: o.student.rollNo,
        roomNo: o.student.roomNo,
        hostelName: o.hostel.name,
        pickupDate: o.pickupDate,
        pickupLabel: o.pickupSlot.label,
        deliveryDate: o.deliveryDate,
        deliveryLabel: o.deliverySlot.label,
        location: o.location,
        instructions: o.instructions,
        services,
        treatments,
        stages: getApplicableStages(services),
        delayed: o.delayed,
        delayReason: o.delayReason,
        delayNewDate: o.delayNewDate,
        countMismatch: o.countMismatch,
        mismatchNote: o.mismatchNote,
        mismatchConfirmedAt: o.mismatchConfirmedAt,
        deliveredConfirmedAt: o.deliveredConfirmedAt,
        items: o.items,
        rating: o.rating,
        createdAt: o.createdAt,
      },
      events,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  action: z.enum([
    "advance",
    "cancel",
    "confirmCounts",
    "confirmMismatch",
    "confirmDelivery",
    "setDelay",
    "rate",
  ]),
  toStatus: z.string().optional(),
  note: z.string().max(400).optional(),
  delayReason: z.string().max(300).optional(),
  delayNewDate: z.string().optional(),
  confirmedItems: z
    .array(z.object({ id: z.string(), confirmedQuantity: z.number().int().min(0).max(50) }))
    .optional(),
  rating: z.number().int().min(1).max(5).optional(),
  comment: z.string().max(400).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());

    const o = await prisma.laundryOrder.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!o) throw new AppError(404, "Order not found");
    const isOwner = o.studentId === user.id;
    const isStaff = user.role === "LAUNDRY_STAFF" || user.role === "ADMIN";

    switch (body.action) {
      case "advance": {
        if (!isStaff) throw new AppError(403, "Only laundry staff can update order stages");
        if (!body.toStatus) throw new AppError(400, "toStatus is required");
        await transition(
          "laundry",
          id,
          body.toStatus,
          { id: user.id, role: user.role, name: user.name },
          {
            note: body.note,
            notifyTitle: `Laundry ${o.orderCode}: ${body.toStatus.replaceAll("_", " ")}`,
            notifyBody: body.note || `Order moved to ${body.toStatus.replaceAll("_", " ")}.`,
            notifyLink: `/laundry/${id}`,
          }
        );
        return NextResponse.json({ ok: true });
      }

      case "cancel": {
        if (!["PLACED", "CONFIRMED"].includes(o.status)) {
          throw new AppError(409, "Orders can only be cancelled before pickup");
        }
        await transition(
          "laundry",
          id,
          "CANCELLED",
          { id: user.id, role: user.role, name: user.name },
          {
            isOwner,
            note: body.note ?? "Cancelled before pickup",
            notifyLink: `/laundry/${id}`,
          }
        );
        // Release both reserved pickup & delivery slots
        await prisma.$transaction([
          prisma.$executeRaw`UPDATE "Slot" SET "bookedCount" = CASE WHEN "bookedCount" > 0 THEN "bookedCount" - 1 ELSE 0 END WHERE "id" = ${o.pickupSlotId}`,
          prisma.$executeRaw`UPDATE "Slot" SET "bookedCount" = CASE WHEN "bookedCount" > 0 THEN "bookedCount" - 1 ELSE 0 END WHERE "id" = ${o.deliverySlotId}`,
        ]);
        return NextResponse.json({ ok: true, status: "CANCELLED" });
      }

      case "confirmCounts": {
        if (!isStaff) throw new AppError(403, "Only laundry staff can confirm item counts");
        if (!body.confirmedItems) throw new AppError(400, "confirmedItems required");
        let mismatch = false;
        for (const ci of body.confirmedItems) {
          const orig = o.items.find((i) => i.id === ci.id);
          if (!orig) continue;
          if (ci.confirmedQuantity !== orig.quantity) mismatch = true;
          await prisma.laundryItem.update({
            where: { id: ci.id },
            data: { confirmedQuantity: ci.confirmedQuantity },
          });
        }
        await prisma.laundryOrder.update({
          where: { id },
          data: {
            countMismatch: mismatch,
            mismatchNote: mismatch
              ? body.note?.trim() || "Staff item count differs from submitted count."
              : null,
          },
        });
        if (mismatch) {
          await notify(
            [o.studentId],
            "LAUNDRY_COUNT_MISMATCH",
            `Count mismatch on ${o.orderCode}`,
            "Laundry staff recorded a different item count at pickup. Please confirm.",
            `/laundry/${id}`,
            "HIGH"
          );
        }
        return NextResponse.json({ ok: true, mismatch });
      }

      case "confirmMismatch": {
        if (!isOwner && user.role !== "ADMIN") throw new AppError(403, "Forbidden");
        await prisma.laundryOrder.update({
          where: { id },
          data: { mismatchConfirmedAt: new Date() },
        });
        return NextResponse.json({ ok: true });
      }

      case "confirmDelivery": {
        if (!isOwner && user.role !== "ADMIN") throw new AppError(403, "Forbidden");
        if (o.status === "OUT_FOR_DELIVERY") {
          await transition(
            "laundry",
            id,
            "DELIVERED",
            { id: user.id, role: user.role, name: user.name },
            {
              isOwner,
              note: "Delivery confirmed by student",
              extraData: { deliveredConfirmedAt: new Date() },
              notifyLink: `/laundry/${id}`,
            }
          );
        } else if (o.status === "DELIVERED") {
          await prisma.laundryOrder.update({
            where: { id },
            data: { deliveredConfirmedAt: new Date() },
          });
        } else {
          throw new AppError(409, "Order is not ready for delivery confirmation");
        }
        return NextResponse.json({ ok: true });
      }

      case "setDelay": {
        if (!isStaff) throw new AppError(403, "Forbidden");
        if (!body.delayReason?.trim()) {
          throw new AppError(400, "Delay reason is required");
        }
        await prisma.laundryOrder.update({
          where: { id },
          data: {
            delayed: true,
            delayReason: body.delayReason.trim(),
            delayNewDate: body.delayNewDate || null,
          },
        });
        await notify(
          [o.studentId],
          "LAUNDRY_DELAYED",
          `Laundry ${o.orderCode} delayed`,
          `${body.delayReason}${body.delayNewDate ? ` (New date: ${body.delayNewDate})` : ""}`,
          `/laundry/${id}`,
          "HIGH"
        );
        return NextResponse.json({ ok: true });
      }

      case "rate": {
        if (!isOwner) throw new AppError(403, "Only the student can rate the order");
        if (o.status !== "DELIVERED") {
          throw new AppError(400, "You can rate an order only after delivery");
        }
        if (!body.rating) throw new AppError(400, "Rating 1–5 is required");
        await prisma.laundryRating.upsert({
          where: { orderId: id },
          update: { rating: body.rating, comment: body.comment?.trim() || null },
          create: {
            orderId: id,
            studentId: user.id,
            rating: body.rating,
            comment: body.comment?.trim() || null,
          },
        });
        return NextResponse.json({ ok: true });
      }
    }
  } catch (err) {
    return handleApiError(err);
  }
}

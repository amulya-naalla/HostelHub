import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { LAUNDRY_SERVICES, LAUNDRY_TREATMENTS } from "@/lib/constants";
import { reserve } from "@/lib/engines/reserve";
import { generateShortCode } from "@/lib/crypto";
import { getUserIdsByRole, notify } from "@/lib/engines/notify";
import { safeJsonParse } from "@/lib/utils";

export async function GET() {
  try {
    const user = await requireApiUser();
    const where: Record<string, unknown> = {};

    if (user.role === "STUDENT") {
      where.studentId = user.id;
    } else if (!["LAUNDRY_STAFF", "ADMIN"].includes(user.role)) {
      throw new AppError(403, "Forbidden");
    }

    const [orders, slots] = await Promise.all([
      prisma.laundryOrder.findMany({
        where,
        include: {
          items: true,
          rating: true,
          student: { select: { name: true, roomNo: true } },
          hostel: { select: { name: true } },
          pickupSlot: { select: { label: true, date: true } },
          deliverySlot: { select: { label: true, date: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
      prisma.slot.findMany({
        where: {
          kind: { in: ["LAUNDRY_PICKUP", "LAUNDRY_DELIVERY"] },
          blocked: false,
          startsAt: { gt: new Date() },
        },
        orderBy: { startsAt: "asc" },
      }),
    ]);

    return NextResponse.json({
      orders: orders.map((o) => ({
        id: o.id,
        orderCode: o.orderCode,
        status: o.status,
        studentName: o.student.name,
        hostelName: o.hostel.name,
        roomNo: o.student.roomNo,
        pickupDate: o.pickupDate,
        pickupLabel: o.pickupSlot.label,
        deliveryDate: o.deliveryDate,
        deliveryLabel: o.deliverySlot.label,
        location: o.location,
        instructions: o.instructions,
        services: safeJsonParse<string[]>(o.servicesJson, []),
        treatments: safeJsonParse<string[]>(o.treatmentsJson, []),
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
      })),
      pickupSlots: slots
        .filter((s) => s.kind === "LAUNDRY_PICKUP")
        .map((s) => ({
          id: s.id,
          date: s.date,
          label: s.label,
          remaining: Math.max(0, s.capacity - s.bookedCount),
        })),
      deliverySlots: slots
        .filter((s) => s.kind === "LAUNDRY_DELIVERY")
        .map((s) => ({
          id: s.id,
          date: s.date,
          label: s.label,
          remaining: Math.max(0, s.capacity - s.bookedCount),
        })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  pickupSlotId: z.string().min(1),
  deliverySlotId: z.string().min(1),
  location: z.string().trim().min(2).max(160),
  instructions: z.string().max(400).optional(),
  services: z.array(z.enum(LAUNDRY_SERVICES)).min(1, "Select at least one service"),
  treatments: z.array(z.enum(LAUNDRY_TREATMENTS)).default([]),
  items: z
    .array(
      z.object({
        garment: z.string().trim().min(1).max(60),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .min(1, "Add at least one garment"),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    if (user.role !== "STUDENT") {
      throw new AppError(403, "Only students can place laundry orders");
    }
    if (!user.hostelId) throw new AppError(400, "No hostel assigned");

    const body = createSchema.parse(await req.json());

    const [pickupSlot, deliverySlot] = await Promise.all([
      prisma.slot.findUnique({ where: { id: body.pickupSlotId } }),
      prisma.slot.findUnique({ where: { id: body.deliverySlotId } }),
    ]);

    if (!pickupSlot || pickupSlot.kind !== "LAUNDRY_PICKUP") {
      throw new AppError(404, "Pickup slot not found");
    }
    if (!deliverySlot || deliverySlot.kind !== "LAUNDRY_DELIVERY") {
      throw new AppError(404, "Delivery slot not found");
    }
    if (pickupSlot.startsAt.getTime() <= Date.now()) {
      throw new AppError(400, "Pickup slot has already started or passed. Choose an upcoming slot.");
    }
    if (!pickupSlot.date || !deliverySlot.date || deliverySlot.date <= pickupSlot.date) {
      throw new AppError(400, "Delivery slot must be on the next day or later after your pickup slot.");
    }

    const orderCode = `LDR-${generateShortCode(6)}`;

    const order = await prisma.$transaction(async (tx) => {
      await reserve(pickupSlot.id, user.id, null, { meta: { orderCode, kind: "pickup" }, tx });
      await reserve(deliverySlot.id, user.id, null, { meta: { orderCode, kind: "delivery" }, tx });

      const created = await tx.laundryOrder.create({
        data: {
          orderCode,
          studentId: user.id,
          hostelId: user.hostelId!,
          status: "PLACED",
          pickupDate: pickupSlot.date || "",
          pickupSlotId: pickupSlot.id,
          deliveryDate: deliverySlot.date || "",
          deliverySlotId: deliverySlot.id,
          location: body.location,
          instructions: body.instructions?.trim() || null,
          servicesJson: JSON.stringify(body.services),
          treatmentsJson: JSON.stringify(body.treatments),
          items: {
            create: body.items.map((i) => ({
              garment: i.garment,
              quantity: i.quantity,
            })),
          },
        },
        include: { items: true },
      });

      await tx.statusEvent.create({
        data: {
          entityType: "laundry",
          entityId: created.id,
          fromStatus: null,
          toStatus: "PLACED",
          actorId: user.id,
          note: "Order placed",
        },
      });
      return created;
    });

    const staffIds = await getUserIdsByRole("LAUNDRY_STAFF");
    await notify(
      staffIds,
      "LAUNDRY_PLACED",
      `New laundry order ${order.orderCode}`,
      `${user.name} requested pickup on ${order.pickupDate}.`,
      `/laundry/${order.id}`
    );

    return NextResponse.json({ id: order.id, orderCode: order.orderCode }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

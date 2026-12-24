import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { transition } from "@/lib/engines/transition";
import { getUserIdsByRole, notify } from "@/lib/engines/notify";
import { parseIstDateTimeLocal } from "@/lib/time";

export async function GET() {
  try {
    const user = await requireApiUser();
    const where: Record<string, unknown> = {};
    if (user.role === "STUDENT") where.studentId = user.id;
    else if (user.role === "WARDEN") where.hostelId = user.hostelId ?? "__none__";
    else if (!["SECURITY", "ADMIN"].includes(user.role)) throw new AppError(403, "Forbidden");

    const requests = await prisma.nightRequest.findMany({
      where,
      include: {
        student: { select: { name: true, roomNo: true, phone: true } },
        hostel: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    });
    return NextResponse.json({ requests });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  type: z.string().trim().min(2).max(80),
  location: z.string().trim().min(2).max(160),
  requestedFor: z.string().min(1),
  note: z.string().max(400).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    if (!user.hostelId) throw new AppError(400, "No hostel assigned");
    const body = createSchema.parse(await req.json());
    const reqDate = parseIstDateTimeLocal(body.requestedFor);

    const created = await prisma.nightRequest.create({
      data: {
        studentId: user.id,
        hostelId: user.hostelId,
        type: body.type,
        location: body.location,
        requestedFor: reqDate,
        note: body.note?.trim() || null,
        status: "REQUESTED",
      },
    });
    const secIds = await getUserIdsByRole("SECURITY");
    await notify(
      secIds,
      "NIGHT_REQUEST",
      `Night security request: ${body.type}`,
      `${user.name} at ${body.location}`,
      "/staff/security"
    );
    return NextResponse.json({ id: created.id, request: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  id: z.string().min(1),
  toStatus: z.enum(["ACCEPTED", "COMPLETED", "CANCELLED"]),
  note: z.string().max(300).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const body = patchSchema.parse(await req.json());
    const existing = await prisma.nightRequest.findUnique({ where: { id: body.id } });
    if (!existing) throw new AppError(404, "Night request not found");

    const extraData =
      body.toStatus === "ACCEPTED"
        ? { acceptedById: user.id }
        : body.toStatus === "COMPLETED"
        ? { completedById: user.id }
        : {};

    await transition(
      "nightRequest",
      body.id,
      body.toStatus,
      { id: user.id, role: user.role, name: user.name },
      {
        isOwner: existing.studentId === user.id,
        note: body.note,
        extraData,
        notifyLink: "/safety",
      }
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { getUserIdsByRole, notify } from "@/lib/engines/notify";

const ackSchema = z.object({
  response: z.enum(["SAFE", "NEED_HELP"]).default("SAFE"),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const body = ackSchema.parse(await req.json().catch(() => ({})));

    const existing = await prisma.broadcast.findUnique({ where: { id } });
    if (!existing || !existing.active) {
      throw new AppError(404, "Broadcast not found");
    }

    const response = body.response;

    await prisma.broadcastAck.upsert({
      where: { broadcastId_userId: { broadcastId: id, userId: user.id } },
      update: { response },
      create: { broadcastId: id, userId: user.id, response },
    });

    // "I need help" immediately raises an SOS to the student's warden and security
    if (response === "NEED_HELP" && user.role === "STUDENT" && user.hostelId) {
      const sos = await prisma.sosAlert.create({
        data: {
          studentId: user.id,
          hostelId: user.hostelId!,
          status: "ACTIVE",
          locationText: `Emergency broadcast: ${existing.title}`,
        },
      });
      await prisma.statusEvent.create({
        data: {
          entityType: "sos",
          entityId: sos.id,
          fromStatus: null,
          toStatus: "ACTIVE",
          actorId: user.id,
          note: `Student tapped "I need help" on broadcast: ${existing.title}`,
        },
      });
      const [wardens, security, admins] = await Promise.all([
        getUserIdsByRole("WARDEN", user.hostelId),
        getUserIdsByRole("SECURITY"),
        getUserIdsByRole("ADMIN"),
      ]);
      await notify(
        [...wardens, ...security, ...admins],
        "SOS_ACTIVE",
        "EMERGENCY: Student needs help",
        `${user.name} tapped "I need help" on broadcast "${existing.title}".`,
        "/staff/security",
        "URGENT"
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

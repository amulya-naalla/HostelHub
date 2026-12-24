import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;

    const existing = await prisma.broadcast.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, "Broadcast not found");

    await prisma.broadcastAck.upsert({
      where: { broadcastId_userId: { broadcastId: id, userId: user.id } },
      update: {},
      create: { broadcastId: id, userId: user.id },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

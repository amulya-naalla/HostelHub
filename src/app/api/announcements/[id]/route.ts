import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser, requireApiRole } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const exists = await prisma.announcement.findUnique({ where: { id } });
    if (!exists) throw new AppError(404, "Announcement not found");

    await prisma.announcementRead.upsert({
      where: { announcementId_userId: { announcementId: id, userId: user.id } },
      update: {},
      create: { announcementId: id, userId: user.id },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  pinned: z.boolean(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiRole(["WARDEN", "SECURITY", "ADMIN"]);
    const { id } = await context.params;
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, "Announcement not found");
    if (user.role === "WARDEN" && existing.authorId !== user.id && existing.hostelId !== user.hostelId) {
      throw new AppError(403, "You can only modify your own hostel's announcements");
    }
    if (user.role === "SECURITY" && existing.authorId !== user.id) {
      throw new AppError(403, "You can only modify announcements you posted");
    }
    const body = patchSchema.parse(await req.json());
    await prisma.announcement.update({
      where: { id },
      data: { pinned: body.pinned },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiRole(["WARDEN", "SECURITY", "ADMIN"]);
    const { id } = await context.params;
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, "Announcement not found");
    if ((user.role === "WARDEN" || user.role === "SECURITY") && existing.authorId !== user.id) {
      throw new AppError(403, "You can only delete announcements you posted");
    }
    await prisma.announcement.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

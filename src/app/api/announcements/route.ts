import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser, requireApiRole } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { notify } from "@/lib/engines/notify";

export async function GET() {
  try {
    const user = await requireApiUser();
    const where: Record<string, unknown> = {};

    if (user.role !== "ADMIN") {
      where.OR = [
        { scope: "ALL" },
        ...(user.hostelId ? [{ scope: "HOSTEL", hostelId: user.hostelId }] : []),
        ...(user.messId ? [{ scope: "MESS", messId: user.messId }] : []),
        { authorId: user.id },
      ];
    }

    const rows = await prisma.announcement.findMany({
      where,
      include: {
        author: { select: { name: true, role: true } },
        hostel: { select: { name: true } },
        mess: { select: { name: true } },
        reads: { select: { userId: true } },
      },
      orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
      take: 60,
    });

    const isStaff = ["WARDEN", "SECURITY", "ADMIN"].includes(user.role);
    const hostels =
      user.role === "SECURITY" || user.role === "ADMIN"
        ? await prisma.hostel.findMany({
            orderBy: { name: "asc" },
            select: { id: true, name: true },
          })
        : undefined;

    return NextResponse.json({
      announcements: rows.map((a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        scope: a.scope,
        hostelName: a.hostel?.name ?? null,
        messName: a.mess?.name ?? null,
        pinned: a.pinned,
        authorName: a.author.name,
        createdAt: a.createdAt,
        read: a.reads.some((r) => r.userId === user.id),
        readCount: isStaff ? a.reads.length : undefined,
        canPin:
          user.role === "ADMIN" ||
          (user.role === "WARDEN" && (a.authorId === user.id || (user.hostelId !== null && a.hostelId === user.hostelId))) ||
          (user.role === "SECURITY" && a.authorId === user.id),
      })),
      unreadCount: rows.filter((a) => !a.reads.some((r) => r.userId === user.id)).length,
      ...(hostels ? { hostels } : {}),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(5).max(3000),
  scope: z.enum(["ALL", "HOSTEL", "MESS"]),
  hostelId: z.string().optional().nullable(),
  messId: z.string().optional().nullable(),
  pinned: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiRole(["WARDEN", "SECURITY", "ADMIN"]);
    const body = createSchema.parse(await req.json());

    // Warden may only post to their own hostel; security may post ALL or HOSTEL; admin may use any scope.
    if (user.role === "WARDEN" && body.scope !== "HOSTEL") {
      throw new AppError(403, "Wardens can only post hostel announcements for their own hostel");
    }
    if (user.role === "SECURITY" && body.scope === "MESS") {
      throw new AppError(403, "Security can only post campus-wide or hostel announcements");
    }

    let hostelId = body.hostelId || null;
    if (body.scope === "HOSTEL") {
      hostelId = user.role === "WARDEN" ? user.hostelId : body.hostelId || null;
      if (!hostelId) throw new AppError(400, "Please select a hostel");
    }
    if (body.scope === "MESS" && !body.messId) {
      throw new AppError(400, "Please select a mess");
    }

    const row = await prisma.announcement.create({
      data: {
        authorId: user.id,
        title: body.title,
        body: body.body,
        scope: body.scope,
        hostelId: body.scope === "HOSTEL" ? hostelId : null,
        messId: body.scope === "MESS" ? body.messId : null,
        pinned: Boolean(body.pinned),
      },
    });

    const recipientWhere: Record<string, unknown> = { isActive: true };
    if (body.scope === "HOSTEL" && hostelId) recipientWhere.hostelId = hostelId;
    if (body.scope === "MESS" && body.messId) recipientWhere.messId = body.messId;

    const recipients = await prisma.user.findMany({
      where: recipientWhere,
      select: { id: true },
    });
    await notify(
      recipients.map((r) => r.id).filter((id) => id !== user.id),
      "ANNOUNCEMENT",
      `Notice: ${body.title}`,
      body.body.slice(0, 140),
      "/announcements"
    );

    return NextResponse.json({ id: row.id, announcement: row }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

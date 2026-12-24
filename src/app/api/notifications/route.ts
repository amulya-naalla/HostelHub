import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const unreadOnly = req.nextUrl.searchParams.get("unreadOnly") === "true";

    const unreadCount = await prisma.notification.count({
      where: { userId: user.id, readAt: null },
    });

    if (unreadOnly) {
      return NextResponse.json({ unreadCount });
    }

    const notifications = await prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 60,
    });

    return NextResponse.json({ unreadCount, notifications });
  } catch (err) {
    return handleApiError(err);
  }
}

const markSchema = z.object({
  ids: z.array(z.string()).optional(),
  all: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const body = markSchema.parse(await req.json());
    const now = new Date();

    if (body.all) {
      await prisma.notification.updateMany({
        where: { userId: user.id, readAt: null },
        data: { readAt: now },
      });
    } else if (body.ids && body.ids.length > 0) {
      await prisma.notification.updateMany({
        where: { userId: user.id, id: { in: body.ids }, readAt: null },
        data: { readAt: now },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

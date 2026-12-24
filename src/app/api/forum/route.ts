import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { FORUM_TOPICS } from "@/lib/constants";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const topic = req.nextUrl.searchParams.get("topic") || "GENERAL";
    const isMod = ["WARDEN", "ADMIN"].includes(user.role);

    const hostelId =
      req.nextUrl.searchParams.get("hostelId") && user.role === "ADMIN"
        ? req.nextUrl.searchParams.get("hostelId")!
        : user.hostelId;

    if (!hostelId) {
      const first = await prisma.hostel.findFirst();
      if (!first) return NextResponse.json({ messages: [] });
      return NextResponse.json({ messages: [], hostelId: first.id });
    }

    const messages = await prisma.forumMessage.findMany({
      where: {
        hostelId,
        ...(topic !== "ALL" ? { topic } : {}),
        ...(isMod ? {} : { hiddenAt: null }),
      },
      include: {
        author: { select: { id: true, name: true, role: true } },
        reports: { select: { reporterId: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    });

    return NextResponse.json({
      hostelId,
      messages: messages.reverse().map((m) => ({
        id: m.id,
        topic: m.topic,
        body: m.body,
        authorId: m.authorId,
        authorName: m.author.name,
        authorRole: m.author.role,
        hiddenAt: m.hiddenAt,
        hiddenReason: m.hiddenReason,
        reportCount: m.reports.length,
        myReported: m.reports.some((r) => r.reporterId === user.id),
        createdAt: m.createdAt,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  topic: z.enum(FORUM_TOPICS),
  body: z.string().trim().min(1).max(500, "Maximum 500 characters per message"),
  hostelId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    if (user.mutedUntil && user.mutedUntil.getTime() > Date.now()) {
      throw new AppError(403, "You are temporarily muted from posting in the forum.");
    }

    const body = createSchema.parse(await req.json());
    const hostelId = user.role === "ADMIN" && body.hostelId ? body.hostelId : user.hostelId;
    if (!hostelId) {
      throw new AppError(400, "No hostel assigned to your account");
    }

    // Rate limit: 5 messages per 30 seconds
    const windowStart = new Date(Date.now() - 30 * 1000);
    const recentCount = await prisma.forumMessage.count({
      where: {
        authorId: user.id,
        createdAt: { gte: windowStart },
      },
    });
    if (recentCount >= 5) {
      throw new AppError(429, "Rate limit: maximum 5 messages every 30 seconds.");
    }

    const msg = await prisma.forumMessage.create({
      data: {
        hostelId,
        authorId: user.id,
        topic: body.topic,
        body: body.body,
      },
    });

    return NextResponse.json({ id: msg.id, message: msg }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

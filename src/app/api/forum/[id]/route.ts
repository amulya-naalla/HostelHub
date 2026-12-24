import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser, requireApiRole, logAudit } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";

const reportSchema = z.object({
  reason: z.string().max(240).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const body = reportSchema.parse(await req.json().catch(() => ({})));

    const msg = await prisma.forumMessage.findUnique({ where: { id } });
    if (!msg) throw new AppError(404, "Message not found");
    if (msg.authorId === user.id) {
      throw new AppError(400, "You cannot report your own message");
    }

    await prisma.messageReport.upsert({
      where: { messageId_reporterId: { messageId: id, reporterId: user.id } },
      update: {},
      create: {
        messageId: id,
        reporterId: user.id,
        reason: body.reason?.trim() || null,
      },
    });

    const distinctReports = await prisma.messageReport.count({
      where: { messageId: id },
    });

    let autoHidden = false;
    if (distinctReports >= 3 && !msg.hiddenAt) {
      await prisma.forumMessage.update({
        where: { id },
        data: {
          hiddenAt: new Date(),
          hiddenReason: "Auto-hidden after 3 distinct reports pending warden review",
        },
      });
      autoHidden = true;
    }

    return NextResponse.json({ ok: true, reportCount: distinctReports, autoHidden });
  } catch (err) {
    return handleApiError(err);
  }
}

const modSchema = z.object({
  action: z.enum(["hide", "unhide", "muteAuthor"]),
  reason: z.string().max(240).optional(),
  muteHours: z.number().int().min(1).max(720).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const mod = await requireApiRole(["WARDEN", "ADMIN"]);
    const { id } = await context.params;
    const body = modSchema.parse(await req.json());

    const msg = await prisma.forumMessage.findUnique({ where: { id } });
    if (!msg) throw new AppError(404, "Message not found");
    if (mod.role === "WARDEN" && mod.hostelId !== msg.hostelId) {
      throw new AppError(403, "You can only moderate your own hostel's forum");
    }

    if (body.action === "hide") {
      await prisma.forumMessage.update({
        where: { id },
        data: {
          hiddenAt: new Date(),
          hiddenById: mod.id,
          hiddenReason: body.reason?.trim() || "Hidden by warden",
        },
      });
      await logAudit({
        actorId: mod.id,
        action: "FORUM_HIDE_MESSAGE",
        entityType: "forumMessage",
        entityId: id,
        reason: body.reason,
      });
    } else if (body.action === "unhide") {
      await prisma.forumMessage.update({
        where: { id },
        data: { hiddenAt: null, hiddenById: null, hiddenReason: null },
      });
      await logAudit({
        actorId: mod.id,
        action: "FORUM_UNHIDE_MESSAGE",
        entityType: "forumMessage",
        entityId: id,
        reason: body.reason,
      });
    } else if (body.action === "muteAuthor") {
      const hours = body.muteHours ?? 24;
      await prisma.user.update({
        where: { id: msg.authorId },
        data: { mutedUntil: new Date(Date.now() + hours * 60 * 60 * 1000) },
      });
      await logAudit({
        actorId: mod.id,
        action: "FORUM_MUTE_USER",
        entityType: "user",
        entityId: msg.authorId,
        reason: body.reason ?? `Muted for ${hours}h`,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

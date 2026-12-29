import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser, logAudit } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { transition } from "@/lib/engines/transition";
import { runScheduledChecks } from "@/lib/rules";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    await runScheduledChecks();
    const { id } = await context.params;

    const c = await prisma.complaint.findUnique({
      where: { id },
      include: {
        hostel: { select: { name: true } },
        author: { select: { id: true, name: true, roomNo: true, rollNo: true } },
        upvotes: { select: { userId: true } },
        duplicateOf: { select: { id: true, title: true, status: true } },
      },
    });
    if (!c) throw new AppError(404, "Complaint not found");

    if (user.role === "STUDENT") {
      const canView =
        c.authorId === user.id || (!c.isPrivate && c.hostelId === user.hostelId);
      if (!canView) {
        throw new AppError(403, "You do not have access to this complaint");
      }
    } else if (user.role === "WARDEN" && user.hostelId && c.hostelId !== user.hostelId) {
      throw new AppError(403, "Access denied for another hostel");
    } else if (
      ["MAINTENANCE", "MESS_STAFF", "LAUNDRY_STAFF"].includes(user.role) &&
      c.isPrivate &&
      c.assigneeRole !== user.role
    ) {
      throw new AppError(403, "Access denied to private complaint assigned to another team");
    }

    const events = await prisma.statusEvent.findMany({
      where: { entityType: "complaint", entityId: id },
      include: { actor: { select: { id: true, name: true, role: true } } },
      orderBy: { at: "asc" },
    });

    const maskAuthorForViewer =
      c.isPrivate && user.role === "MESS_STAFF" && c.authorId !== user.id;

    const sanitizedEvents = events.map((ev) => ({
      id: ev.id,
      fromStatus: ev.fromStatus,
      toStatus: ev.toStatus,
      note: ev.note,
      at: ev.at,
      actor: ev.actor
        ? {
            name:
              maskAuthorForViewer && ev.actor.id === c.authorId
                ? "Hostel Resident"
                : ev.actor.name,
            role: ev.actor.role,
          }
        : null,
    }));

    return NextResponse.json({
      complaint: {
        id: c.id,
        title: c.title,
        category: c.category,
        description: c.description,
        imageUrl: c.imageUrl,
        status: c.status,
        assigneeRole: c.assigneeRole,
        hostelName: c.hostel.name,
        isPrivate: c.isPrivate,
        duplicateOf: c.duplicateOf,
        linkedOrderId: c.linkedOrderId,
        rejectReason: c.rejectReason,
        reopenReason: c.reopenReason,
        escalatedToWardenAt: c.escalatedToWardenAt,
        escalatedToAdminAt: c.escalatedToAdminAt,
        resolvedAt: c.resolvedAt,
        closedAt: c.closedAt,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        isMine: c.authorId === user.id,
        authorLabel:
          c.authorId === user.id || (user.role !== "STUDENT" && !maskAuthorForViewer)
            ? `${c.author.name}${c.author.roomNo ? ` (Rm ${c.author.roomNo})` : ""}`
            : "Hostel Resident",
        upvoteCount: c.upvotes.length,
        myUpvoted: c.upvotes.some((u) => u.userId === user.id),
      },
      events: sanitizedEvents,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  action: z.enum(["status", "markDuplicate"]),
  toStatus: z
    .enum(["PENDING", "ONGOING", "RESOLVED", "CLOSED", "REOPENED", "REJECTED"])
    .optional(),
  note: z.string().max(500).optional(),
  duplicateOfId: z.string().optional(),
  adminOverrideReason: z.string().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());

    const existing = await prisma.complaint.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, "Complaint not found");

    if (user.role === "WARDEN" && user.hostelId && existing.hostelId !== user.hostelId) {
      throw new AppError(403, "Access denied for another hostel");
    }
    if (
      ["MAINTENANCE", "MESS_STAFF", "LAUNDRY_STAFF"].includes(user.role) &&
      existing.assigneeRole !== user.role
    ) {
      throw new AppError(403, "This complaint is assigned to another team");
    }

    if (body.action === "markDuplicate") {
      if (user.role === "STUDENT") {
        throw new AppError(403, "Only staff can mark duplicates");
      }
      if (!body.duplicateOfId || body.duplicateOfId === id) {
        throw new AppError(400, "Valid target complaint ID required");
      }
      const target = await prisma.complaint.findUnique({ where: { id: body.duplicateOfId } });
      if (!target) throw new AppError(404, "Target complaint not found");

      await prisma.complaint.update({
        where: { id },
        data: { duplicateOfId: target.id },
      });
      await logAudit({
        actorId: user.id,
        action: "COMPLAINT_MARK_DUPLICATE",
        entityType: "complaint",
        entityId: id,
        reason: body.note ?? `Duplicate of ${target.id}`,
        details: { duplicateOfId: target.id },
      });
      return NextResponse.json({ ok: true });
    }

    if (!body.toStatus) throw new AppError(400, "toStatus is required");

    const now = new Date();
    const extraData: Record<string, unknown> = {};
    if (body.toStatus === "PENDING") extraData.acknowledgedAt = now;
    if (body.toStatus === "RESOLVED") extraData.resolvedAt = now;
    if (body.toStatus === "CLOSED") extraData.closedAt = now;
    if (body.toStatus === "REJECTED") extraData.rejectReason = body.note?.trim() ?? null;
    if (body.toStatus === "REOPENED") extraData.reopenReason = body.note?.trim() ?? null;

    await transition(
      "complaint",
      id,
      body.toStatus,
      { id: user.id, role: user.role, name: user.name, hostelId: user.hostelId },
      {
        note: body.note,
        extraData,
        notifyLink: `/complaints/${id}`,
        isOwner: existing.authorId === user.id,
        adminOverrideReason: body.adminOverrideReason,
      }
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

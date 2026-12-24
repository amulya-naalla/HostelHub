import { NextResponse } from "next/server";
import { requireApiRole, logAudit } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DEMO_MODE } from "@/lib/constants";
import { handleApiError, AppError } from "@/lib/errors";
import { runSeed } from "../../../../../prisma/seed";

export async function POST() {
  try {
    if (!DEMO_MODE) {
      throw new AppError(403, "Demo reset is disabled outside DEMO_MODE");
    }
    const admin = await requireApiRole(["ADMIN"]);

    await prisma.$transaction(async (tx) => {
      await tx.broadcastAck.deleteMany();
      await tx.broadcast.deleteMany();
      await tx.messageReport.deleteMany();
      await tx.forumMessage.deleteMany();
      await tx.announcementRead.deleteMany();
      await tx.announcement.deleteMany();
      await tx.laundryRating.deleteMany();
      await tx.laundryItem.deleteMany();
      await tx.laundryOrder.deleteMany();
      await tx.noShow.deleteMany();
      await tx.booking.deleteMany();
      await tx.slot.deleteMany();
      await tx.mealFeedback.deleteMany();
      await tx.mealPause.deleteMany();
      await tx.mealSkip.deleteMany();
      await tx.menuItem.deleteMany();
      await tx.complaintUpvote.deleteMany();
      await tx.complaint.deleteMany();
      await tx.outpass.deleteMany();
      await tx.sosAlert.deleteMany();
      await tx.nightRequest.deleteMany();
      await tx.visitor.deleteMany();
      await tx.incident.deleteMany();
      await tx.notification.deleteMany();
      await tx.smsOutbox.deleteMany();
      await tx.statusEvent.deleteMany();
      await tx.auditLog.deleteMany();
    });

    await runSeed(prisma);

    await logAudit({
      actorId: admin.id,
      action: "DEMO_RESET",
      entityType: "system",
      entityId: "database",
      reason: "Admin triggered demo data reset",
    });

    return NextResponse.json({ ok: true, message: "Demo data reset successfully" });
  } catch (err) {
    return handleApiError(err);
  }
}

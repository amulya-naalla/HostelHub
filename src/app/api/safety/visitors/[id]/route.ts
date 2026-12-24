import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { encryptText, randomToken, sha256 } from "@/lib/crypto";
import { transition } from "@/lib/engines/transition";
import { getUserIdsByRole, notify } from "@/lib/engines/notify";

const patchSchema = z.object({
  action: z.enum(["studentConfirm", "approve", "reject", "cancel", "scanIn", "scanOut"]),
  note: z.string().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());

    const v = await prisma.visitor.findUnique({ where: { id } });
    if (!v) throw new AppError(404, "Visitor pass not found");
    if (user.role === "WARDEN" && user.hostelId && v.hostelId !== user.hostelId) {
      throw new AppError(403, "You can only manage visitors for your own hostel");
    }
    const isOwner = v.studentId === user.id;

    switch (body.action) {
      case "studentConfirm": {
        await transition(
          "visitor",
          id,
          "PENDING_WARDEN",
          { id: user.id, role: user.role, name: user.name },
          {
            isOwner,
            note: "Confirmed by student",
            extraData: { studentConfirmed: true },
          }
        );
        const wardens = await getUserIdsByRole("WARDEN", v.hostelId);
        await notify(
          wardens,
          "VISITOR_PENDING",
          "Visitor confirmed by student",
          `${v.visitorName} is awaiting warden approval.`,
          "/staff/warden"
        );
        return NextResponse.json({ ok: true });
      }
      case "approve": {
        const raw = `HH-VP-${randomToken(14)}`;
        await transition(
          "visitor",
          id,
          "APPROVED",
          { id: user.id, role: user.role, name: user.name },
          {
            note: body.note ?? "Approved",
            extraData: {
              qrTokenHash: sha256(raw),
              qrTokenEnc: encryptText(raw),
              wardenNote: body.note?.trim() ?? null,
            },
            notifyLink: "/safety",
          }
        );
        return NextResponse.json({ ok: true });
      }
      case "reject": {
        await transition(
          "visitor",
          id,
          "REJECTED",
          { id: user.id, role: user.role, name: user.name },
          {
            isOwner,
            note: body.note ?? "Rejected",
            extraData: { wardenNote: body.note?.trim() ?? null },
            notifyLink: "/safety",
          }
        );
        return NextResponse.json({ ok: true });
      }
      case "cancel": {
        await transition(
          "visitor",
          id,
          "CANCELLED",
          { id: user.id, role: user.role, name: user.name },
          { isOwner, note: body.note ?? "Cancelled", notifyLink: "/safety" }
        );
        return NextResponse.json({ ok: true });
      }
      case "scanIn": {
        await transition(
          "visitor",
          id,
          "IN",
          { id: user.id, role: user.role, name: user.name },
          {
            note: "Visitor checked in at gate",
            extraData: { actualInAt: new Date() },
            notifyLink: "/safety",
          }
        );
        return NextResponse.json({ ok: true });
      }
      case "scanOut": {
        await transition(
          "visitor",
          id,
          "OUT",
          { id: user.id, role: user.role, name: user.name },
          {
            note: "Visitor checked out at gate",
            extraData: { actualOutAt: new Date() },
            notifyLink: "/safety",
          }
        );
        return NextResponse.json({ ok: true });
      }
    }
  } catch (err) {
    return handleApiError(err);
  }
}

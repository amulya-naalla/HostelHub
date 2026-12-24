import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { transition } from "@/lib/engines/transition";

const schema = z.object({
  toStatus: z.enum(["ACKNOWLEDGED", "RESOLVED"]),
  note: z.string().max(400).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiRole(["WARDEN", "SECURITY", "ADMIN"]);
    const { id } = await context.params;
    const body = schema.parse(await req.json());

    const existing = await prisma.sosAlert.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, "SOS alert not found");
    if (user.role === "WARDEN" && user.hostelId && existing.hostelId !== user.hostelId) {
      throw new AppError(403, "You can only manage SOS alerts for your own hostel");
    }

    const now = new Date();

    const extraData =
      body.toStatus === "ACKNOWLEDGED"
        ? { acknowledgedById: user.id, acknowledgedAt: now }
        : {
            resolvedById: user.id,
            resolvedAt: now,
            resolutionNote: body.note?.trim() ?? null,
          };

    await transition(
      "sos",
      id,
      body.toStatus,
      { id: user.id, role: user.role, name: user.name },
      {
        note: body.note,
        extraData,
        notifyTitle:
          body.toStatus === "ACKNOWLEDGED" ? "Help is on the way" : "SOS alert resolved",
        notifyBody:
          body.toStatus === "ACKNOWLEDGED"
            ? `${user.name} acknowledged your SOS alert.`
            : `Your SOS alert was marked resolved${body.note ? `: ${body.note}` : ""}.`,
        notifyLink: "/safety",
        notifyPriority: "URGENT",
      }
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

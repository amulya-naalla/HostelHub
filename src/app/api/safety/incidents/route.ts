import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser, requireApiRole } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { transition } from "@/lib/engines/transition";
import { getUserIdsByRole, notify } from "@/lib/engines/notify";

export async function GET() {
  try {
    const user = await requireApiUser();
    const isPrivileged = ["WARDEN", "SECURITY", "ADMIN"].includes(user.role);

    const where = isPrivileged ? {} : { reporterId: user.id };
    const incidents = await prisma.incident.findMany({
      where,
      include: {
        reporter: { select: { name: true, role: true, roomNo: true } },
        hostel: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    });

    return NextResponse.json({ incidents });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  title: z.string().trim().min(4).max(140),
  description: z.string().trim().min(10).max(2000),
  location: z.string().trim().min(2).max(160),
  imageUrl: z.string().max(500).optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const body = createSchema.parse(await req.json());
    if (body.imageUrl && !body.imageUrl.startsWith("/api/uploads/")) {
      throw new AppError(400, "Invalid image URL");
    }

    const row = await prisma.incident.create({
      data: {
        reporterId: user.id,
        hostelId: user.hostelId,
        title: body.title,
        description: body.description,
        location: body.location,
        imageUrl: body.imageUrl ?? null,
        status: "REPORTED",
      },
    });

    const [wardens, sec, admins] = await Promise.all([
      getUserIdsByRole("WARDEN", user.hostelId),
      getUserIdsByRole("SECURITY"),
      getUserIdsByRole("ADMIN"),
    ]);
    await notify(
      [...wardens, ...sec, ...admins],
      "INCIDENT_REPORTED",
      `Incident reported: ${body.title}`,
      `Location: ${body.location}`,
      "/safety",
      "HIGH"
    );

    return NextResponse.json({ id: row.id, incident: row }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  id: z.string().min(1),
  toStatus: z.enum(["UNDER_REVIEW", "RESOLVED"]),
  note: z.string().max(400).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireApiRole(["WARDEN", "SECURITY", "ADMIN"]);
    const body = patchSchema.parse(await req.json());
    await transition(
      "incident",
      body.id,
      body.toStatus,
      { id: user.id, role: user.role, name: user.name },
      {
        note: body.note,
        extraData:
          body.toStatus === "RESOLVED"
            ? { resolutionNote: body.note?.trim() ?? null }
            : {},
        notifyLink: "/safety",
      }
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

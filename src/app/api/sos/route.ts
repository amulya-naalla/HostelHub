import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { getUserIdsByRole, notify } from "@/lib/engines/notify";
import { runScheduledChecks } from "@/lib/rules";

const createSchema = z.object({
  locationText: z.string().max(240).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export async function GET() {
  try {
    const user = await requireApiUser();
    await runScheduledChecks();

    const where: Record<string, unknown> = {};
    if (user.role === "STUDENT") {
      where.studentId = user.id;
    } else if (user.role === "WARDEN") {
      where.hostelId = user.hostelId ?? "__none__";
    } else if (!["SECURITY", "ADMIN"].includes(user.role)) {
      throw new AppError(403, "Forbidden");
    }

    const alerts = await prisma.sosAlert.findMany({
      where,
      include: {
        student: {
          select: {
            id: true,
            name: true,
            rollNo: true,
            roomNo: true,
            phone: true,
            trustedContacts: {
              select: { id: true, name: true, phone: true, relation: true },
            },
          },
        },
        hostel: { select: { name: true } },
      },
      orderBy: [{ createdAt: "desc" }],
      take: 40,
    });

    const canSeeTrustedContacts = ["WARDEN", "SECURITY", "ADMIN"].includes(user.role);

    return NextResponse.json({
      alerts: alerts.map((a) => ({
        id: a.id,
        studentName: a.student.name,
        rollNo: a.student.rollNo,
        roomNo: a.student.roomNo,
        studentPhone: a.student.phone,
        hostelName: a.hostel.name,
        status: a.status,
        locationText: a.locationText,
        latitude: a.latitude,
        longitude: a.longitude,
        escalatedAt: a.escalatedAt,
        acknowledgedAt: a.acknowledgedAt,
        resolvedAt: a.resolvedAt,
        resolutionNote: a.resolutionNote,
        createdAt: a.createdAt,
        // Privacy rule: trusted contacts ONLY visible to staff during an active/acknowledged SOS
        trustedContacts:
          canSeeTrustedContacts && a.status !== "RESOLVED"
            ? a.student.trustedContacts
            : [],
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    if (!user.hostelId) {
      throw new AppError(400, "No hostel assigned to your account");
    }
    const body = createSchema.parse(await req.json());

    const alert = await prisma.$transaction(async (tx) => {
      const row = await tx.sosAlert.create({
        data: {
          studentId: user.id,
          hostelId: user.hostelId!,
          status: "ACTIVE",
          locationText: body.locationText?.trim() || "Campus hostel",
          latitude: body.latitude ?? null,
          longitude: body.longitude ?? null,
        },
      });
      await tx.statusEvent.create({
        data: {
          entityType: "sos",
          entityId: row.id,
          fromStatus: null,
          toStatus: "ACTIVE",
          actorId: user.id,
          note: body.locationText ?? "SOS triggered",
        },
      });
      return row;
    });

    const [wardens, security, admins] = await Promise.all([
      getUserIdsByRole("WARDEN", user.hostelId),
      getUserIdsByRole("SECURITY"),
      getUserIdsByRole("ADMIN"),
    ]);

    await notify(
      [...wardens, ...security, ...admins],
      "SOS_ACTIVE",
      "EMERGENCY: SOS Alert Triggered",
      `${user.name} (${user.hostelName ?? "Hostel"}) triggered an SOS alert. Location: ${alert.locationText}.`,
      "/staff/security",
      "URGENT"
    );

    return NextResponse.json({ id: alert.id, status: alert.status }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiRole, logAudit } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { hashPassword } from "@/lib/crypto";
import { notify } from "@/lib/engines/notify";
import { setSetting } from "@/lib/settings";
import { getIstDateString } from "@/lib/time";
import { DEMO_MODE, ROLES } from "@/lib/constants";

export async function GET() {
  try {
    await requireApiRole(["ADMIN"]);
    const today = getIstDateString();

    const [
      hostels,
      messes,
      facilities,
      settings,
      users,
      upcomingSportsSlots,
      activeBlocks,
      auditLogs,
    ] = await Promise.all([
      prisma.hostel.findMany({ orderBy: { name: "asc" } }),
      prisma.mess.findMany({ orderBy: { name: "asc" } }),
      prisma.facility.findMany({
        include: { units: { orderBy: { name: "asc" } } },
        orderBy: { name: "asc" },
      }),
      prisma.setting.findMany({ orderBy: { key: "asc" } }),
      prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          rollNo: true,
          roomNo: true,
          parentMobile: true,
          hostelId: true,
          messId: true,
          sportsBlockedUntil: true,
          mutedUntil: true,
          hostel: { select: { name: true } },
          mess: { select: { name: true } },
        },
        orderBy: [{ role: "asc" }, { name: "asc" }],
        take: 120,
      }),
      prisma.slot.findMany({
        where: { kind: "SPORT", date: { gte: today } },
        orderBy: { startsAt: "asc" },
        take: 80,
      }),
      prisma.user.findMany({
        where: { sportsBlockedUntil: { gt: new Date() } },
        select: { id: true, name: true, email: true, sportsBlockedUntil: true },
      }),
      prisma.auditLog.findMany({
        include: { actor: { select: { name: true, role: true } } },
        orderBy: { at: "desc" },
        take: 30,
      }),
    ]);

    return NextResponse.json({
      demoMode: DEMO_MODE,
      hostels,
      messes,
      facilities,
      settings,
      users,
      sportsSlots: upcomingSportsSlots,
      blockedStudents: activeBlocks,
      auditLogs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("updateSetting"),
    key: z.string().min(1),
    value: z.string().max(200),
  }),
  z.object({
    action: z.literal("updateMessCapacity"),
    messId: z.string().min(1),
    monthlyCapacity: z.number().int().min(1).max(2000),
  }),
  z.object({
    action: z.literal("updateFacilityCapacity"),
    facilityId: z.string().min(1),
    capacityPerUnit: z.number().int().min(1).max(500),
  }),
  z.object({
    action: z.literal("blockSlot"),
    slotId: z.string().min(1),
    reason: z.string().trim().min(2).max(200),
  }),
  z.object({
    action: z.literal("unblockSlot"),
    slotId: z.string().min(1),
  }),
  z.object({
    action: z.literal("liftSportsBlock"),
    studentId: z.string().min(1),
    reason: z.string().trim().min(2).max(200),
  }),
  z.object({
    action: z.literal("updateUser"),
    userId: z.string().min(1),
    hostelId: z.string().optional().nullable(),
    parentMobile: z.string().optional().nullable(),
    photoUrl: z.string().optional().nullable(),
    messId: z.string().optional().nullable(),
    reason: z.string().trim().min(2).max(200),
  }),
  z.object({
    action: z.literal("updateHostelCluster"),
    hostelId: z.string().min(1),
    cluster: z.string().trim().min(1).max(60),
  }),
  z.object({
    action: z.literal("importRoster"),
    csv: z.string().min(5).max(50000),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const admin = await requireApiRole(["ADMIN"]);
    const body = actionSchema.parse(await req.json());

    switch (body.action) {
      case "updateSetting": {
        await setSetting(body.key, body.value);
        await logAudit({
          actorId: admin.id,
          action: "SETTING_UPDATED",
          entityType: "setting",
          entityId: body.key,
          details: { value: body.value },
        });
        return NextResponse.json({ ok: true });
      }

      case "updateMessCapacity": {
        await prisma.mess.update({
          where: { id: body.messId },
          data: { monthlyCapacity: body.monthlyCapacity },
        });
        await prisma.slot.updateMany({
          where: { kind: "MESS_MONTHLY", resourceId: body.messId },
          data: { capacity: body.monthlyCapacity },
        });
        await logAudit({
          actorId: admin.id,
          action: "MESS_CAPACITY_UPDATED",
          entityType: "mess",
          entityId: body.messId,
          details: { monthlyCapacity: body.monthlyCapacity },
        });
        return NextResponse.json({ ok: true });
      }

      case "updateFacilityCapacity": {
        await prisma.facility.update({
          where: { id: body.facilityId },
          data: { capacityPerUnit: body.capacityPerUnit },
        });
        const units = await prisma.facilityUnit.findMany({
          where: { facilityId: body.facilityId },
          select: { id: true },
        });
        await prisma.slot.updateMany({
          where: { kind: "SPORT", resourceId: { in: units.map((u) => u.id) } },
          data: { capacity: body.capacityPerUnit },
        });
        return NextResponse.json({ ok: true });
      }

      case "blockSlot": {
        const slot = await prisma.slot.update({
          where: { id: body.slotId },
          data: { blocked: true, blockReason: body.reason },
        });
        const affected = await prisma.booking.findMany({
          where: { slotId: body.slotId, status: "BOOKED" },
        });
        if (affected.length > 0) {
          await prisma.booking.updateMany({
            where: { id: { in: affected.map((b) => b.id) } },
            data: { status: "BLOCKED_CANCELLED", exclusiveKey: null },
          });
          await prisma.slot.update({
            where: { id: body.slotId },
            data: { bookedCount: 0 },
          });
          await notify(
            affected.map((b) => b.studentId),
            "SLOT_BLOCKED",
            "Booked sports slot blocked",
            `${slot.label ?? "Your slot"} was blocked by Admin: ${body.reason}`,
            "/sports",
            "HIGH"
          );
        }
        await logAudit({
          actorId: admin.id,
          action: "SLOT_BLOCKED",
          entityType: "slot",
          entityId: body.slotId,
          reason: body.reason,
        });
        return NextResponse.json({ ok: true, affected: affected.length });
      }

      case "unblockSlot": {
        await prisma.slot.update({
          where: { id: body.slotId },
          data: { blocked: false, blockReason: null },
        });
        return NextResponse.json({ ok: true });
      }

      case "liftSportsBlock": {
        await prisma.$transaction([
          prisma.user.update({
            where: { id: body.studentId },
            data: { sportsBlockedUntil: null },
          }),
          prisma.noShow.updateMany({
            where: { studentId: body.studentId, waivedAt: null },
            data: { waivedAt: new Date(), waivedById: admin.id },
          }),
        ]);
        await logAudit({
          actorId: admin.id,
          action: "SPORTS_BLOCK_LIFTED",
          entityType: "user",
          entityId: body.studentId,
          reason: body.reason,
        });
        await notify(
          [body.studentId],
          "SPORTS_UNBLOCKED",
          "Sports booking restored",
          `Your booking restriction was lifted by Admin: ${body.reason}`,
          "/sports"
        );
        return NextResponse.json({ ok: true });
      }

      case "updateUser": {
        await prisma.user.update({
          where: { id: body.userId },
          data: {
            ...(body.hostelId !== undefined ? { hostelId: body.hostelId } : {}),
            ...(body.parentMobile !== undefined ? { parentMobile: body.parentMobile } : {}),
            ...(body.photoUrl !== undefined ? { photoUrl: body.photoUrl } : {}),
            ...(body.messId !== undefined ? { messId: body.messId } : {}),
          },
        });
        await logAudit({
          actorId: admin.id,
          action: "USER_PROFILE_OVERRIDE",
          entityType: "user",
          entityId: body.userId,
          reason: body.reason,
        });
        return NextResponse.json({ ok: true });
      }

      case "updateHostelCluster": {
        await prisma.hostel.update({
          where: { id: body.hostelId },
          data: { cluster: body.cluster },
        });
        return NextResponse.json({ ok: true });
      }

      case "importRoster": {
        // CSV columns: name,email,role,hostel,roomNo,rollNo,parentMobile
        const lines = body.csv
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length === 0) throw new AppError(400, "CSV is empty");

        const hostels = await prisma.hostel.findMany();
        const hostelMap = new Map(hostels.map((h) => [h.name.toLowerCase(), h.id]));
        const defaultPass = await hashPassword("Password@123");

        let imported = 0;
        for (let i = 0; i < lines.length; i++) {
          const cols = lines[i].split(",").map((c) => c.trim());
          if (i === 0 && cols[1]?.toLowerCase() === "email") continue;
          const [name, email, rawRole, hostelName, roomNo, rollNo, parentMobile] = cols;
          if (!name || !email) continue;
          const role = (rawRole || "STUDENT").toUpperCase();
          if (!(ROLES as readonly string[]).includes(role)) continue;

          await prisma.user.upsert({
            where: { email: email.toLowerCase() },
            update: {
              name,
              role,
              hostelId: hostelName ? hostelMap.get(hostelName.toLowerCase()) ?? null : undefined,
              roomNo: roomNo || undefined,
              rollNo: rollNo || undefined,
              parentMobile: parentMobile || undefined,
            },
            create: {
              name,
              email: email.toLowerCase(),
              passwordHash: defaultPass,
              role,
              hostelId: hostelName ? hostelMap.get(hostelName.toLowerCase()) ?? null : null,
              roomNo: roomNo || null,
              rollNo: rollNo || null,
              parentMobile: parentMobile || null,
            },
          });
          imported++;
        }
        await logAudit({
          actorId: admin.id,
          action: "ROSTER_IMPORT",
          entityType: "user",
          entityId: "bulk",
          details: { imported },
        });
        return NextResponse.json({ ok: true, imported });
      }
    }
  } catch (err) {
    return handleApiError(err);
  }
}

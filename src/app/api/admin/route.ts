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
      mealSlots,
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
          phone: true,
          isActive: true,
          photoUrl: true,
          hostelId: true,
          messId: true,
          sportsBlockedUntil: true,
          mutedUntil: true,
          hostel: { select: { name: true } },
          mess: { select: { name: true } },
        },
        orderBy: [{ role: "asc" }, { name: "asc" }],
        take: 300,
      }),
      prisma.slot.findMany({
        where: { kind: "SPORT", date: { gte: today } },
        orderBy: { startsAt: "asc" },
        take: 80,
      }),
      prisma.slot.findMany({
        where: { kind: "MEAL", date: { gte: today } },
        orderBy: [{ resourceId: "asc" }, { startsAt: "asc" }],
        take: 500,
        select: {
          id: true,
          resourceId: true,
          label: true,
          date: true,
          capacity: true,
          bookedCount: true,
          blocked: true,
        },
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

    const unitCodeLookup = new Map<string, string>();
    for (const s of upcomingSportsSlots) {
      if (s.checkInCode && !unitCodeLookup.has(s.resourceId)) {
        unitCodeLookup.set(s.resourceId, s.checkInCode);
      }
    }

    return NextResponse.json({
      demoMode: DEMO_MODE,
      hostels,
      messes,
      facilities,
      settings,
      users,
      sportsSlots: upcomingSportsSlots,
      mealSlots,
      venueCodes: facilities.flatMap((f) =>
        f.units.map((u) => ({
          id: u.id,
          venue: `${f.name} · ${u.name}`,
          sport: f.sport,
          checkInCode: unitCodeLookup.get(u.id) ?? null,
        }))
      ),
      blockedStudents: activeBlocks,
      auditLogs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const ROOM_NO_RE = /^[A-Za-z0-9][A-Za-z0-9\-/ ]{0,19}$/;
const PHONE_FORMAT_RE = /^\+?[0-9][0-9\s\-()]{8,19}$/;

function isValidPhone(val: string): boolean {
  if (!PHONE_FORMAT_RE.test(val)) return false;
  const digits = val.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

const createUserSchema = z
  .object({
    action: z.literal("createUser"),
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email(),
    role: z.enum(ROLES),
    password: z.string().min(8).max(100),
    hostelId: z.string().optional().nullable(),
    messId: z.string().optional().nullable(),
    roomNo: z.string().trim().max(20).optional().nullable(),
    rollNo: z.string().trim().max(30).optional().nullable(),
    parentMobile: z.string().trim().max(24).optional().nullable(),
    phone: z.string().trim().max(24).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const room = data.roomNo?.trim() ?? "";
    const parentMobile = data.parentMobile?.trim() ?? "";
    const phone = data.phone?.trim() ?? "";

    if (data.role === "STUDENT" && !room) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["roomNo"],
        message: "Room number is required for students",
      });
    } else if (room && !ROOM_NO_RE.test(room)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["roomNo"],
        message: "Enter a valid room number (letters, numbers, -, /)",
      });
    }

    if (data.role === "STUDENT" && !parentMobile) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["parentMobile"],
        message: "Parent mobile number is required for students",
      });
    } else if (parentMobile && !isValidPhone(parentMobile)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["parentMobile"],
        message: "Enter a valid parent mobile number (10-15 digits)",
      });
    }

    if (phone && !isValidPhone(phone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "Enter a valid phone number (10-15 digits)",
      });
    }
  });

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
  z.object({
    action: z.literal("createUser"),
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email(),
    role: z.enum(ROLES),
    password: z.string().min(8).max(100),
    hostelId: z.string().optional().nullable(),
    messId: z.string().optional().nullable(),
    roomNo: z.string().trim().max(20).optional().nullable(),
    rollNo: z.string().trim().max(30).optional().nullable(),
    parentMobile: z.string().trim().max(24).optional().nullable(),
    phone: z.string().trim().max(24).optional().nullable(),
  }),
  z.object({
    action: z.literal("updateUserAccount"),
    userId: z.string().min(1),
    isActive: z.boolean().optional(),
    newPassword: z.string().min(8).max(100).optional(),
    name: z.string().trim().min(2).max(100).optional(),
    role: z.enum(ROLES).optional(),
    hostelId: z.string().optional().nullable(),
    messId: z.string().optional().nullable(),
    roomNo: z.string().max(20).optional().nullable(),
    rollNo: z.string().max(30).optional().nullable(),
    parentMobile: z.string().max(20).optional().nullable(),
    photoUrl: z.string().max(500).optional().nullable(),
    reason: z.string().trim().max(200).optional(),
  }),
  z.object({
    action: z.literal("updateMealSlotCapacity"),
    resourceId: z.string().min(3), // "${messId}:${meal}"
    label: z.string().max(80), // batch label, e.g. "Batch 1 (08:00)"
    capacity: z.number().int().min(1).max(2000),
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

      case "createUser": {
        createUserSchema.parse(body);
        const email = body.email.toLowerCase();
        const [emailTaken, rollTaken] = await Promise.all([
          prisma.user.findUnique({ where: { email }, select: { id: true } }),
          body.rollNo
            ? prisma.user.findUnique({
                where: { rollNo: body.rollNo.toUpperCase() },
                select: { id: true },
              })
            : Promise.resolve(null),
        ]);
        if (emailTaken) throw new AppError(409, "A user with this email already exists");
        if (rollTaken) throw new AppError(409, "A user with this roll number already exists");

        const created = await prisma.user.create({
          data: {
            name: body.name,
            email,
            passwordHash: await hashPassword(body.password),
            role: body.role,
            hostelId: body.hostelId ?? null,
            messId: body.messId ?? null,
            roomNo: body.roomNo ?? null,
            rollNo: body.rollNo?.toUpperCase() ?? null,
            parentMobile: body.parentMobile ?? null,
            phone: body.phone ?? null,
          },
        });
        await logAudit({
          actorId: admin.id,
          action: "USER_CREATED",
          entityType: "user",
          entityId: created.id,
          details: { email, role: body.role },
        });
        return NextResponse.json({ ok: true, id: created.id });
      }

      case "updateUserAccount": {
        if (body.userId === admin.id && body.isActive === false) {
          throw new AppError(400, "You cannot deactivate your own admin account");
        }
        const target = await prisma.user.findUnique({ where: { id: body.userId } });
        if (!target) throw new AppError(404, "User not found");
        if (body.rollNo) {
          const rollTaken = await prisma.user.findFirst({
            where: { rollNo: body.rollNo.toUpperCase(), id: { not: body.userId } },
            select: { id: true },
          });
          if (rollTaken) throw new AppError(409, "Roll number already in use");
        }
        await prisma.user.update({
          where: { id: body.userId },
          data: {
            ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
            ...(body.newPassword ? { passwordHash: await hashPassword(body.newPassword) } : {}),
            ...(body.name !== undefined ? { name: body.name } : {}),
            ...(body.role !== undefined ? { role: body.role } : {}),
            ...(body.hostelId !== undefined ? { hostelId: body.hostelId } : {}),
            ...(body.messId !== undefined ? { messId: body.messId } : {}),
            ...(body.roomNo !== undefined ? { roomNo: body.roomNo } : {}),
            ...(body.rollNo !== undefined ? { rollNo: body.rollNo?.toUpperCase() ?? null } : {}),
            ...(body.parentMobile !== undefined ? { parentMobile: body.parentMobile } : {}),
            ...(body.photoUrl !== undefined ? { photoUrl: body.photoUrl } : {}),
          },
        });
        // Deactivated users lose all sessions
        if (body.isActive === false) {
          await prisma.session.deleteMany({ where: { userId: body.userId } });
        }
        await logAudit({
          actorId: admin.id,
          action: "USER_ACCOUNT_UPDATED",
          entityType: "user",
          entityId: body.userId,
          reason: body.reason ?? null,
          details: {
            isActive: body.isActive,
            role: body.role,
            passwordReset: Boolean(body.newPassword),
          },
        });
        return NextResponse.json({ ok: true });
      }

      case "updateMealSlotCapacity": {
        const where: Record<string, unknown> = {
          kind: "MEAL",
          resourceId: body.resourceId,
          label: body.label,
          date: { gte: getIstDateString() },
        };
        const targets = await prisma.slot.findMany({
          where,
          select: { id: true, bookedCount: true, label: true, date: true },
        });
        if (targets.length === 0) throw new AppError(404, "No matching meal slots found");
        const maxBooked = Math.max(...targets.map((t) => t.bookedCount));
        if (body.capacity < maxBooked) {
          throw new AppError(
            400,
            `Capacity cannot be below already-booked count (${maxBooked})`
          );
        }
        await prisma.slot.updateMany({
          where: { id: { in: targets.map((t) => t.id) } },
          data: { capacity: body.capacity },
        });
        await logAudit({
          actorId: admin.id,
          action: "MEAL_SLOT_CAPACITY_UPDATED",
          entityType: "slot",
          entityId: body.resourceId,
          details: {
            capacity: body.capacity,
            slotsUpdated: targets.length,
            label: body.label ?? null,
          },
        });
        return NextResponse.json({ ok: true, updated: targets.length });
      }
    }
  } catch (err) {
    return handleApiError(err);
  }
}

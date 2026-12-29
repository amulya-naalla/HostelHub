import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser, requireApiRole, logAudit } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { notify } from "@/lib/engines/notify";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const activeOnly = req.nextUrl.searchParams.get("active") === "true";

    const rows = await prisma.broadcast.findMany({
      where: activeOnly ? { active: true } : undefined,
      include: {
        author: { select: { name: true, role: true } },
        acks: {
          select: {
            userId: true,
            response: true,
            ackedAt: true,
            user: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 15,
    });

    const isStaff = ["WARDEN", "SECURITY", "ADMIN"].includes(user.role);
    let totalStudents = 0;
    let studentLookup: { id: string; name: string; hostelName: string | null }[] = [];

    if (isStaff && !activeOnly) {
      const students = await prisma.user.findMany({
        where: { role: "STUDENT", isActive: true },
        select: { id: true, name: true, hostel: { select: { name: true } } },
      });
      totalStudents = students.length;
      studentLookup = students.map((s) => ({
        id: s.id,
        name: s.name,
        hostelName: s.hostel?.name ?? null,
      }));
    }

    return NextResponse.json({
      broadcasts: rows.map((b) => {
        const ackedIds = new Set(b.acks.map((a) => a.userId));
        const safe = b.acks
          .filter((a) => a.response !== "NEED_HELP")
          .map((a) => ({ id: a.userId, name: a.user.name }));
        const needHelp = b.acks
          .filter((a) => a.response === "NEED_HELP")
          .map((a) => ({ id: a.userId, name: a.user.name }));
        return {
          id: b.id,
          title: b.title,
          message: b.message,
          severity: b.severity,
          active: b.active,
          authorName: b.author.name,
          createdAt: b.createdAt,
          acked: ackedIds.has(user.id),
          myResponse:
            b.acks.find((a) => a.userId === user.id)?.response ?? null,
          ackCount: b.acks.length,
          ...(isStaff && !activeOnly
            ? {
                totalStudents,
                safeList: safe.slice(0, 100),
                needHelpList: needHelp.slice(0, 100),
                nonResponders: studentLookup
                  .filter((s) => !ackedIds.has(s.id))
                  .slice(0, 50),
              }
            : {}),
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  title: z.string().trim().min(3).max(120),
  message: z.string().trim().min(5).max(800),
  severity: z.enum(["INFO", "WARNING", "EMERGENCY"]).default("EMERGENCY"),
  confirmed: z.boolean(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiRole(["WARDEN", "ADMIN"]);
    const body = createSchema.parse(await req.json());
    if (!body.confirmed) {
      throw new AppError(400, "Please confirm before sending a campus-wide broadcast");
    }

    const broadcast = await prisma.broadcast.create({
      data: {
        authorId: user.id,
        title: body.title,
        message: body.message,
        severity: body.severity,
        active: true,
      },
    });

    const users = await prisma.user.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    await notify(
      users.map((u) => u.id),
      "BROADCAST",
      body.title,
      body.message,
      "/dashboard",
      body.severity === "EMERGENCY" ? "URGENT" : "HIGH"
    );

    return NextResponse.json({ id: broadcast.id, broadcast }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  id: z.string().min(1),
  active: z.boolean(),
});

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireApiRole(["WARDEN", "ADMIN"]);
    const body = patchSchema.parse(await req.json());

    const existing = await prisma.broadcast.findUnique({ where: { id: body.id } });
    if (!existing) {
      throw new AppError(404, "Broadcast not found");
    }

    const updated = await prisma.broadcast.update({
      where: { id: body.id },
      data: { active: body.active },
    });

    await logAudit({
      actorId: user.id,
      action: body.active ? "BROADCAST_RESUMED" : "BROADCAST_STOPPED",
      entityType: "broadcast",
      entityId: body.id,
      details: { title: existing.title },
    });

    return NextResponse.json({ ok: true, broadcast: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

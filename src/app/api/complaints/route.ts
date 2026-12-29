import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { COMPLAINT_CATEGORIES, COMPLAINT_CATEGORY_ROLE } from "@/lib/constants";
import { getIstDateString, istToUtc } from "@/lib/time";
import { getNumberSetting } from "@/lib/settings";
import { getUserIdsByRole, notify } from "@/lib/engines/notify";
import { runScheduledChecks } from "@/lib/rules";

const createComplaintSchema = z.object({
  title: z.string().trim().min(5, "Title must be at least 5 characters").max(140),
  category: z.enum(COMPLAINT_CATEGORIES),
  description: z.string().trim().min(10, "Please add a short description").max(2000),
  imageUrl: z.string().max(500).optional().nullable(),
  isPrivate: z.boolean().optional(),
  linkedOrderId: z.string().optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    await runScheduledChecks();

    const sp = req.nextUrl.searchParams;
    const category = sp.get("category");
    const status = sp.get("status");
    const mine = sp.get("mine") === "true";

    const where: Record<string, unknown> = {};
    if (category && category !== "ALL") where.category = category;
    if (status && status !== "ALL") where.status = status;

    if (user.role === "STUDENT") {
      if (mine) {
        where.authorId = user.id;
      } else {
        // Students see public complaints from their hostel + their own (including private)
        where.OR = [
          { authorId: user.id },
          { isPrivate: false, hostelId: user.hostelId ?? "__none__" },
        ];
      }
    } else if (user.role === "WARDEN") {
      where.hostelId = user.hostelId ?? "__none__";
    } else if (["MAINTENANCE", "MESS_STAFF", "LAUNDRY_STAFF"].includes(user.role)) {
      if (sp.get("scope") !== "all") {
        where.assigneeRole = user.role;
      }
    }

    const complaints = await prisma.complaint.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        hostel: { select: { name: true } },
        author: { select: { id: true, name: true, roomNo: true } },
        upvotes: { select: { userId: true } },
      },
      take: 100,
    });

    // Anonymize upvotes: return ONLY count and whether current user upvoted
    const data = complaints.map((c) => ({
      id: c.id,
      title: c.title,
      category: c.category,
      description: c.description,
      imageUrl: c.imageUrl,
      status: c.status,
      assigneeRole: c.assigneeRole,
      hostelId: c.hostelId,
      hostelName: c.hostel.name,
      isPrivate: c.isPrivate,
      duplicateOfId: c.duplicateOfId,
      linkedOrderId: c.linkedOrderId,
      rejectReason: c.rejectReason,
      reopenReason: c.reopenReason,
      escalatedToWardenAt: c.escalatedToWardenAt,
      escalatedToAdminAt: c.escalatedToAdminAt,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      isMine: c.authorId === user.id,
      authorLabel:
        c.authorId === user.id ||
        (user.role !== "STUDENT" && !(c.isPrivate && user.role === "MESS_STAFF"))
          ? `${c.author.name}${c.author.roomNo ? ` (Rm ${c.author.roomNo})` : ""}`
          : "Hostel Resident",
      upvoteCount: c.upvotes.length,
      myUpvoted: c.upvotes.some((u) => u.userId === user.id),
    }));

    return NextResponse.json({ complaints: data });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    if (user.role !== "STUDENT") {
      throw new AppError(403, "Only students can raise complaints");
    }
    if (!user.hostelId) {
      throw new AppError(400, "No hostel assigned to your account");
    }

    const body = createComplaintSchema.parse(await req.json());

    // Enforce daily complaint limit (default 5 per IST day)
    const dailyLimit = await getNumberSetting("complaint_daily_limit", 5);
    const todayIst = getIstDateString();
    const dayStartUtc = istToUtc(todayIst, 0, 0);
    const countToday = await prisma.complaint.count({
      where: {
        authorId: user.id,
        createdAt: { gte: dayStartUtc },
      },
    });
    if (user.role === "STUDENT" && countToday >= dailyLimit) {
      throw new AppError(
        429,
        `Daily limit reached: you can raise up to ${dailyLimit} complaints per day.`
      );
    }

    let hostelId = user.hostelId;
    if (!hostelId) {
      const firstHostel = await prisma.hostel.findFirst();
      if (!firstHostel) throw new AppError(400, "No hostel configured");
      hostelId = firstHostel.id;
    }

    // Validate image URL if provided (must be our safe uploads endpoint)
    if (body.imageUrl && !body.imageUrl.startsWith("/api/uploads/")) {
      throw new AppError(400, "Invalid image URL");
    }

    if (body.linkedOrderId) {
      const order = await prisma.laundryOrder.findUnique({
        where: { id: body.linkedOrderId },
        select: { studentId: true },
      });
      const staffRoles = ["WARDEN", "SECURITY", "ADMIN", "MESS_STAFF", "LAUNDRY_STAFF", "MAINTENANCE"];
      if (!order || (order.studentId !== user.id && !staffRoles.includes(user.role))) {
        throw new AppError(400, "Linked laundry order not found");
      }
    }

    const assigneeRole = COMPLAINT_CATEGORY_ROLE[body.category];

    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.complaint.create({
        data: {
          authorId: user.id,
          hostelId,
          category: body.category,
          title: body.title,
          description: body.description,
          imageUrl: body.imageUrl ?? null,
          isPrivate: Boolean(body.isPrivate),
          linkedOrderId: body.linkedOrderId ?? null,
          assigneeRole,
          status: "REPORTED",
        },
      });
      await tx.statusEvent.create({
        data: {
          entityType: "complaint",
          entityId: row.id,
          fromStatus: null,
          toStatus: "REPORTED",
          actorId: user.id,
          note: "Complaint submitted",
        },
      });
      return row;
    });

    const recipients = await getUserIdsByRole(assigneeRole, hostelId);
    await notify(
      recipients,
      "COMPLAINT_NEW",
      `New ${body.category} complaint`,
      body.title,
      `/complaints/${created.id}`,
      body.isPrivate ? "HIGH" : "NORMAL"
    );

    return NextResponse.json({ id: created.id, complaint: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

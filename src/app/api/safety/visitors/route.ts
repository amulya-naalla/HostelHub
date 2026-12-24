import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { decryptText } from "@/lib/crypto";
import { notify, getUserIdsByRole } from "@/lib/engines/notify";
import { parseIstDateTimeLocal } from "@/lib/time";

export async function GET() {
  try {
    const user = await requireApiUser();
    const where: Record<string, unknown> = {};
    if (user.role === "STUDENT") where.studentId = user.id;
    else if (user.role === "WARDEN") where.hostelId = user.hostelId ?? "__none__";
    else if (!["SECURITY", "ADMIN"].includes(user.role)) throw new AppError(403, "Forbidden");

    const rows = await prisma.visitor.findMany({
      where,
      include: {
        student: { select: { name: true, roomNo: true, rollNo: true } },
        hostel: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({
      visitors: rows.map((v) => {
        let qrToken: string | null = null;
        if (
          (v.studentId === user.id || user.role === "SECURITY" || user.role === "ADMIN") &&
          v.qrTokenEnc &&
          ["APPROVED", "IN"].includes(v.status)
        ) {
          try {
            qrToken = decryptText(v.qrTokenEnc);
          } catch {
            qrToken = null;
          }
        }
        return {
          id: v.id,
          studentId: v.studentId,
          studentName: v.student.name,
          roomNo: v.student.roomNo,
          hostelName: v.hostel.name,
          visitorName: v.visitorName,
          visitorPhone: v.visitorPhone,
          relation: v.relation,
          purpose: v.purpose,
          expectedAt: v.expectedAt,
          initiatedBy: v.initiatedBy,
          status: v.status,
          actualInAt: v.actualInAt,
          actualOutAt: v.actualOutAt,
          wardenNote: v.wardenNote,
          qrToken,
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  studentEmailOrRoll: z.string().optional(),
  visitorName: z.string().trim().min(2).max(100),
  visitorPhone: z.string().trim().min(6).max(20),
  relation: z.string().trim().min(2).max(60),
  purpose: z.string().trim().min(2).max(200),
  expectedAt: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const body = createSchema.parse(await req.json());
    const expectedAt = parseIstDateTimeLocal(body.expectedAt);

    let studentId = user.id;
    let hostelId = user.hostelId;
    let initiatedBy: "STUDENT" | "SECURITY" = "STUDENT";
    let status = "PENDING_WARDEN";
    let studentConfirmed = true;

    if (user.role === "SECURITY" || user.role === "ADMIN") {
      if (!body.studentEmailOrRoll?.trim()) {
        throw new AppError(400, "Specify student email or roll number for unannounced visitor");
      }
      const key = body.studentEmailOrRoll.trim();
      const student = await prisma.user.findFirst({
        where: {
          role: "STUDENT",
          OR: [{ email: key.toLowerCase() }, { rollNo: key.toUpperCase() }],
        },
      });
      if (!student || !student.hostelId) {
        throw new AppError(404, "Student not found");
      }
      studentId = student.id;
      hostelId = student.hostelId;
      initiatedBy = "SECURITY";
      status = "AWAITING_STUDENT";
      studentConfirmed = false;
    } else if (user.role !== "STUDENT") {
      throw new AppError(403, "Forbidden");
    }

    if (!hostelId) throw new AppError(400, "No hostel assigned");

    const v = await prisma.visitor.create({
      data: {
        studentId,
        hostelId,
        visitorName: body.visitorName,
        visitorPhone: body.visitorPhone,
        relation: body.relation,
        purpose: body.purpose,
        expectedAt,
        initiatedBy,
        studentConfirmed,
        status,
      },
    });

    if (initiatedBy === "SECURITY") {
      await notify(
        [studentId],
        "VISITOR_UNANNOUNCED",
        "Unannounced visitor waiting",
        `${body.visitorName} (${body.relation}) is at the gate. Please confirm or reject.`,
        "/safety",
        "HIGH"
      );
    } else {
      const wardens = await getUserIdsByRole("WARDEN", hostelId);
      await notify(
        wardens,
        "VISITOR_PENDING",
        "Visitor approval requested",
        `${user.name} requested a pass for ${body.visitorName}.`,
        "/staff/warden"
      );
    }

    return NextResponse.json({ id: v.id, status: v.status }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

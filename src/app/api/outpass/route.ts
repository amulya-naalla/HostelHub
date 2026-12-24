import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { generateOtp, sha256, decryptText } from "@/lib/crypto";
import { getSmsProvider } from "@/lib/sms";
import { formatIstDateTime, parseIstDateTimeLocal } from "@/lib/time";
import { runScheduledChecks } from "@/lib/rules";

const createSchema = z.object({
  outAt: z.string().min(1),
  expectedInAt: z.string().min(1),
  destination: z.string().trim().min(2).max(160),
  reason: z.string().trim().min(3).max(500),
});

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    await runScheduledChecks();

    const status = req.nextUrl.searchParams.get("status");
    const where: Record<string, unknown> = {};
    if (status && status !== "ALL") where.status = status;

    if (user.role === "STUDENT") {
      where.studentId = user.id;
    } else if (user.role === "WARDEN") {
      where.hostelId = user.hostelId ?? "__none__";
    } else if (!["SECURITY", "ADMIN"].includes(user.role)) {
      throw new AppError(403, "Forbidden");
    }

    const rows = await prisma.outpass.findMany({
      where,
      include: {
        student: {
          select: {
            id: true,
            name: true,
            rollNo: true,
            roomNo: true,
            parentMobile: true,
            photoUrl: true,
          },
        },
        hostel: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const outpasses = rows.map((o) => {
      let qrToken: string | null = null;
      if (
        o.studentId === user.id &&
        o.qrTokenEnc &&
        (o.status === "APPROVED" || o.status === "OUT")
      ) {
        try {
          qrToken = decryptText(o.qrTokenEnc);
        } catch {
          qrToken = null;
        }
      }
      return {
        id: o.id,
        studentId: o.studentId,
        studentName: o.student.name,
        rollNo: o.student.rollNo,
        roomNo: o.student.roomNo,
        hostelName: o.hostel.name,
        outAt: o.outAt,
        expectedInAt: o.expectedInAt,
        actualOutAt: o.actualOutAt,
        actualInAt: o.actualInAt,
        destination: o.destination,
        reason: o.reason,
        status: o.status,
        late: o.late,
        arrivedAt: o.arrivedAt,
        wardenNote: o.wardenNote,
        otpExpiresAt: o.otpExpiresAt,
        otpAttempts: o.otpAttempts,
        otpLocked: o.otpLocked,
        otpResendCount: o.otpResendCount,
        mealsPausedForTrip: o.mealsPausedForTrip,
        qrToken,
        createdAt: o.createdAt,
      };
    });

    return NextResponse.json({ outpasses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    if (user.role !== "STUDENT") {
      throw new AppError(403, "Only students can request an outpass");
    }
    if (!user.hostelId) {
      throw new AppError(400, "No hostel assigned to your account");
    }
    if (!user.parentMobile) {
      throw new AppError(400, "No registered parent mobile number on file. Contact admin.");
    }

    const body = createSchema.parse(await req.json());
    const outAt = parseIstDateTimeLocal(body.outAt);
    const expectedInAt = parseIstDateTimeLocal(body.expectedInAt);
    const now = new Date();

    if (outAt.getTime() <= now.getTime()) {
      throw new AppError(400, "Out time must be in the future");
    }
    if (expectedInAt.getTime() <= outAt.getTime()) {
      throw new AppError(400, "Expected return time must be after out time");
    }

    const activeExisting = await prisma.outpass.findFirst({
      where: {
        studentId: user.id,
        status: { in: ["AWAITING_PARENT", "PENDING_WARDEN", "APPROVED", "OUT"] },
      },
    });
    if (activeExisting) {
      throw new AppError(
        409,
        "You already have an active outpass. Cancel or complete it before creating a new one."
      );
    }

    const otp = generateOtp();
    const otpExpiresAt = new Date(now.getTime() + 10 * 60 * 1000);

    const outpass = await prisma.$transaction(async (tx) => {
      const row = await tx.outpass.create({
        data: {
          studentId: user.id,
          hostelId: user.hostelId!,
          outAt,
          expectedInAt,
          destination: body.destination,
          reason: body.reason,
          status: "AWAITING_PARENT",
          otpHash: sha256(otp),
          otpExpiresAt,
          otpAttempts: 0,
          otpResendCount: 0,
          otpLastSentAt: now,
          otpLocked: false,
        },
      });
      await tx.statusEvent.create({
        data: {
          entityType: "outpass",
          entityId: row.id,
          fromStatus: null,
          toStatus: "AWAITING_PARENT",
          actorId: user.id,
          note: "Outpass requested; OTP sent to parent",
        },
      });
      return row;
    });

    const smsBody = `HostelHub Outpass OTP for ${user.name}: ${otp} (valid 10 min). Leaving: ${formatIstDateTime(outAt)} IST. Returning: ${formatIstDateTime(expectedInAt)} IST. Destination: ${body.destination}. Reason: ${body.reason}.`;
    await getSmsProvider().send(user.parentMobile, smsBody, "OUTPASS_OTP");

    return NextResponse.json({ id: outpass.id, status: outpass.status }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { decryptText, encryptText, generateOtp, randomToken, sha256 } from "@/lib/crypto";
import { transition, getStaffRecipientsForHostel } from "@/lib/engines/transition";
import { getSmsProvider } from "@/lib/sms";
import { notify } from "@/lib/engines/notify";
import { formatIstDateTime, getIstDateString } from "@/lib/time";
import { runScheduledChecks } from "@/lib/rules";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    await runScheduledChecks();
    const { id } = await context.params;

    const o = await prisma.outpass.findUnique({
      where: { id },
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
    });
    if (!o) throw new AppError(404, "Outpass not found");

    if (user.role === "STUDENT" && o.studentId !== user.id) {
      throw new AppError(403, "Access denied");
    }
    if (user.role === "WARDEN" && user.hostelId && o.hostelId !== user.hostelId) {
      throw new AppError(403, "Access denied for another hostel");
    }
    if (!["STUDENT", "WARDEN", "SECURITY", "ADMIN"].includes(user.role)) {
      throw new AppError(403, "Access denied");
    }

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

    const events = await prisma.statusEvent.findMany({
      where: { entityType: "outpass", entityId: id },
      include: { actor: { select: { name: true, role: true } } },
      orderBy: { at: "asc" },
    });

    return NextResponse.json({
      outpass: {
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
        otpLastSentAt: o.otpLastSentAt,
        mealsPausedForTrip: o.mealsPausedForTrip,
        qrToken,
        createdAt: o.createdAt,
      },
      events,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  action: z.enum([
    "verifyOtp",
    "resendOtp",
    "approve",
    "reject",
    "cancel",
    "arrived",
    "pauseMeals",
  ]),
  otp: z.string().optional(),
  note: z.string().max(500).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());

    const o = await prisma.outpass.findUnique({
      where: { id },
      include: { student: { select: { id: true, name: true, parentMobile: true } } },
    });
    if (!o) throw new AppError(404, "Outpass not found");

    const isOwner = o.studentId === user.id;

    switch (body.action) {
      case "verifyOtp": {
        if (!isOwner && user.role !== "ADMIN") {
          throw new AppError(403, "Only the requesting student can submit parent OTP");
        }
        if (o.status !== "AWAITING_PARENT") {
          throw new AppError(409, "OTP verification is no longer pending");
        }
        if (o.otpLocked) {
          throw new AppError(429, "OTP locked after 5 failed attempts. Cancel and create a new outpass.");
        }
        if (!o.otpExpiresAt || o.otpExpiresAt.getTime() < Date.now()) {
          throw new AppError(400, "OTP has expired. Request a resend.");
        }
        const provided = (body.otp || "").trim();
        if (!/^\d{6}$/.test(provided)) {
          throw new AppError(400, "Enter the 6-digit OTP");
        }
        if (sha256(provided) !== o.otpHash) {
          const updated = await prisma.outpass.update({
            where: { id },
            data: { otpAttempts: { increment: 1 } },
            select: { otpAttempts: true },
          });
          const locked = updated.otpAttempts >= 5;
          if (locked) {
            await prisma.outpass.update({
              where: { id },
              data: { otpLocked: true },
            });
          }
          throw new AppError(
            locked ? 429 : 400,
            locked
              ? "Too many wrong attempts. OTP is now locked. Please cancel and create a new outpass."
              : `Incorrect OTP. ${Math.max(0, 5 - updated.otpAttempts)} attempt(s) left.`
          );
        }

        const wardens = await getStaffRecipientsForHostel(["WARDEN"], o.hostelId);
        await transition(
          "outpass",
          id,
          "PENDING_WARDEN",
          { id: user.id, role: user.role, name: user.name },
          {
            isOwner,
            note: "Parent OTP verified",
            notifyUserIds: wardens,
            notifyTitle: "Outpass awaiting approval",
            notifyBody: `${o.student.name} submitted a parent-verified outpass to ${o.destination}.`,
            notifyLink: `/outpass/${id}`,
          }
        );
        return NextResponse.json({ ok: true, status: "PENDING_WARDEN" });
      }

      case "resendOtp": {
        if (!isOwner && user.role !== "ADMIN") throw new AppError(403, "Forbidden");
        if (o.status !== "AWAITING_PARENT") {
          throw new AppError(409, "Cannot resend OTP at this stage");
        }
        if (o.otpLocked) {
          throw new AppError(429, "OTP is locked due to failed attempts. Cancel and create again.");
        }
        if (o.otpResendCount >= 3) {
          throw new AppError(429, "Maximum of 3 OTP resends reached");
        }
        if (o.otpLastSentAt && Date.now() - o.otpLastSentAt.getTime() < 60_000) {
          const waitSec = Math.ceil((60_000 - (Date.now() - o.otpLastSentAt.getTime())) / 1000);
          throw new AppError(429, `Please wait ${waitSec}s before resending OTP`);
        }
        if (!o.student.parentMobile) {
          throw new AppError(400, "No registered parent mobile number");
        }
        const otp = generateOtp();
        const now = new Date();
        await prisma.outpass.update({
          where: { id },
          data: {
            otpHash: sha256(otp),
            otpExpiresAt: new Date(now.getTime() + 10 * 60 * 1000),
            otpResendCount: o.otpResendCount + 1,
            otpLastSentAt: now,
            otpAttempts: 0,
          },
        });
        await getSmsProvider().send(
          o.student.parentMobile,
          `[RESEND] HostelHub Outpass OTP for ${o.student.name}: ${otp} (valid 10 min). Leaving: ${formatIstDateTime(o.outAt)} IST. Returning: ${formatIstDateTime(o.expectedInAt)} IST. Reason: ${o.reason}.`,
          "OUTPASS_OTP"
        );
        return NextResponse.json({ ok: true, resendCount: o.otpResendCount + 1 });
      }

      case "approve": {
        if (!["WARDEN", "ADMIN"].includes(user.role)) {
          throw new AppError(403, "Only a warden or admin can approve outpasses");
        }
        if (user.role === "WARDEN" && user.hostelId !== o.hostelId) {
          throw new AppError(403, "You can only approve outpasses for your own hostel");
        }
        if (isOwner) {
          throw new AppError(403, "You cannot approve your own outpass");
        }
        const rawQr = `HH-OP-${randomToken(18)}`;
        await transition(
          "outpass",
          id,
          "APPROVED",
          { id: user.id, role: user.role, name: user.name },
          {
            note: body.note ?? "Approved",
            extraData: {
              qrTokenHash: sha256(rawQr),
              qrTokenEnc: encryptText(rawQr),
              wardenNote: body.note?.trim() ?? null,
            },
            notifyTitle: "Outpass approved!",
            notifyBody: "Your QR gate pass is ready. You can also pause mess meals for your trip.",
            notifyLink: `/outpass/${id}`,
          }
        );
        return NextResponse.json({ ok: true, status: "APPROVED" });
      }

      case "reject": {
        if (!["WARDEN", "ADMIN"].includes(user.role)) {
          throw new AppError(403, "Only a warden or admin can reject outpasses");
        }
        if (user.role === "WARDEN" && user.hostelId !== o.hostelId) {
          throw new AppError(403, "You can only reject outpasses for your own hostel");
        }
        await transition(
          "outpass",
          id,
          "REJECTED",
          { id: user.id, role: user.role, name: user.name },
          {
            note: body.note,
            extraData: { wardenNote: body.note?.trim() ?? null },
            notifyLink: `/outpass/${id}`,
          }
        );
        return NextResponse.json({ ok: true, status: "REJECTED" });
      }

      case "cancel": {
        await transition(
          "outpass",
          id,
          "CANCELLED",
          { id: user.id, role: user.role, name: user.name },
          {
            isOwner,
            note: body.note ?? "Cancelled",
            extraData: { qrTokenHash: null, qrTokenEnc: null },
            notifyLink: `/outpass/${id}`,
          }
        );
        return NextResponse.json({ ok: true, status: "CANCELLED" });
      }

      case "arrived": {
        if (!isOwner) throw new AppError(403, "Only the student can confirm safe arrival");
        if (o.status !== "OUT") {
          throw new AppError(409, "Safe arrival is only available while signed out");
        }
        if (o.arrivedAt) {
          return NextResponse.json({ ok: true, arrivedAt: o.arrivedAt });
        }
        const now = new Date();
        await prisma.outpass.update({
          where: { id },
          data: { arrivedAt: now },
        });
        const wardens = await getStaffRecipientsForHostel(["WARDEN"], o.hostelId);
        await notify(
          wardens,
          "OUTPASS_SAFE_ARRIVAL",
          "Safe arrival confirmed",
          `${o.student.name} tapped "I have reached" for ${o.destination}.`,
          `/outpass/${id}`
        );
        return NextResponse.json({ ok: true, arrivedAt: now });
      }

      case "pauseMeals": {
        if (!isOwner) throw new AppError(403, "Forbidden");
        if (!["APPROVED", "OUT"].includes(o.status)) {
          throw new AppError(409, "Meals can only be paused for an approved outpass");
        }
        if (o.mealsPausedForTrip) {
          return NextResponse.json({ ok: true, alreadyPaused: true });
        }
        const startDate = getIstDateString(o.outAt);
        const endDate = getIstDateString(o.expectedInAt);
        await prisma.$transaction([
          prisma.mealPause.create({
            data: {
              studentId: user.id,
              startDate,
              endDate,
              reason: `Outpass trip to ${o.destination}`,
            },
          }),
          prisma.outpass.update({
            where: { id },
            data: { mealsPausedForTrip: true },
          }),
        ]);
        return NextResponse.json({ ok: true, startDate, endDate });
      }
    }
  } catch (err) {
    return handleApiError(err);
  }
}

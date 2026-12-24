import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";
import { sha256 } from "@/lib/crypto";
import { transition } from "@/lib/engines/transition";

const scanSchema = z.object({
  token: z.string().trim().min(4),
  confirm: z.boolean().optional(),
  direction: z.enum(["EXIT", "RETURN"]).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiRole(["SECURITY", "ADMIN"]);
    const body = scanSchema.parse(await req.json());
    const tokenHash = sha256(body.token);

    const outpass = await prisma.outpass.findUnique({
      where: { qrTokenHash: tokenHash },
      include: {
        student: {
          select: { id: true, name: true, rollNo: true, roomNo: true, photoUrl: true },
        },
        hostel: { select: { name: true } },
      },
    });

    if (!outpass) {
      // Check visitor pass token as convenience error message
      throw new AppError(404, "Invalid or unknown QR pass token");
    }

    if (outpass.studentId === user.id) {
      throw new AppError(403, "You cannot scan your own outpass");
    }

    const now = new Date();
    const minExitTime = new Date(outpass.outAt.getTime() - 30 * 60 * 1000);

    // Inspect-only mode before confirm
    if (!body.confirm) {
      let suggestedDirection: "EXIT" | "RETURN" | null = null;
      let warning: string | null = null;

      if (outpass.status === "APPROVED") {
        if (outpass.actualOutAt) {
          throw new AppError(409, "Exit QR already used");
        }
        if (now.getTime() < minExitTime.getTime()) {
          warning = "Too early for exit scan (allowed from 30 min before out time).";
        } else if (now.getTime() > outpass.expectedInAt.getTime()) {
          warning = "Pass window has expired.";
        } else {
          suggestedDirection = "EXIT";
        }
      } else if (outpass.status === "OUT") {
        if (outpass.actualInAt) {
          throw new AppError(409, "Return QR already used");
        }
        suggestedDirection = "RETURN";
        if (now.getTime() > outpass.expectedInAt.getTime()) {
          warning = "Late return — student is past expected return time.";
        }
      } else if (outpass.status === "RETURNED") {
        throw new AppError(409, "This QR pass has already been fully used (exit and return recorded).");
      } else {
        throw new AppError(409, `Outpass is not active (status: ${outpass.status})`);
      }

      return NextResponse.json({
        outpass: {
          id: outpass.id,
          studentName: outpass.student.name,
          rollNo: outpass.student.rollNo,
          roomNo: outpass.student.roomNo,
          photoUrl: outpass.student.photoUrl,
          hostelName: outpass.hostel.name,
          destination: outpass.destination,
          reason: outpass.reason,
          outAt: outpass.outAt,
          expectedInAt: outpass.expectedInAt,
          actualOutAt: outpass.actualOutAt,
          actualInAt: outpass.actualInAt,
          status: outpass.status,
        },
        suggestedDirection,
        warning,
      });
    }

    // Confirm scan direction
    const direction = body.direction ?? (outpass.status === "APPROVED" ? "EXIT" : "RETURN");

    if (direction === "EXIT") {
      if (outpass.status !== "APPROVED" || outpass.actualOutAt) {
        throw new AppError(409, "Exit scan already recorded or pass not approved");
      }
      if (now.getTime() < minExitTime.getTime()) {
        throw new AppError(400, "Exit scan allowed only from 30 minutes before out time");
      }
      if (now.getTime() > outpass.expectedInAt.getTime()) {
        throw new AppError(400, "Outpass window has already passed");
      }
      await transition(
        "outpass",
        outpass.id,
        "OUT",
        { id: user.id, role: user.role, name: user.name },
        {
          note: "Gate exit confirmed",
          extraData: { actualOutAt: now, exitScannedById: user.id },
          notifyTitle: "Gate exit recorded",
          notifyBody: "Have a safe trip! Remember to tap 'I have reached' when you arrive.",
          notifyLink: `/outpass/${outpass.id}`,
        }
      );
      return NextResponse.json({ ok: true, direction: "EXIT", status: "OUT", late: false });
    }

    // RETURN scan
    if (outpass.status !== "OUT" || outpass.actualInAt) {
      throw new AppError(409, "Return scan already recorded or student has not exited");
    }
    const isLate = now.getTime() > outpass.expectedInAt.getTime();
    await transition(
      "outpass",
      outpass.id,
      "RETURNED",
      { id: user.id, role: user.role, name: user.name },
      {
        note: isLate ? "Gate return confirmed (LATE)" : "Gate return confirmed",
        extraData: {
          actualInAt: now,
          returnScannedById: user.id,
          late: isLate,
        },
        notifyTitle: isLate ? "Late gate return recorded" : "Gate return recorded",
        notifyBody: isLate
          ? "Your return was logged after the expected return time."
          : "Welcome back to campus!",
        notifyLink: `/outpass/${outpass.id}`,
        notifyPriority: isLate ? "HIGH" : "NORMAL",
      }
    );
    return NextResponse.json({ ok: true, direction: "RETURN", status: "RETURNED", late: isLate });
  } catch (err) {
    return handleApiError(err);
  }
}

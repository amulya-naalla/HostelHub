import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, sha256 } from "@/lib/crypto";
import { logAudit } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";

const MAX_ATTEMPTS = 5;

const resetSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Reset code must be 6 digits"),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100, "Password must be at most 100 characters"),
});

function hashesEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  try {
    const body = resetSchema.parse(await req.json());
    const email = body.email.toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, isActive: true },
    });

    if (!user || !user.isActive) {
      throw new AppError(400, "Invalid or expired reset code. Request a new code.");
    }

    const reset = await prisma.passwordReset.findFirst({
      where: { userId: user.id, usedAt: null },
      orderBy: { createdAt: "desc" },
    });

    if (!reset || reset.expiresAt.getTime() < Date.now()) {
      throw new AppError(400, "Invalid or expired reset code. Request a new code.");
    }

    if (reset.attempts >= MAX_ATTEMPTS) {
      await prisma.passwordReset.update({
        where: { id: reset.id },
        data: { usedAt: new Date() },
      });
      throw new AppError(400, "Too many failed attempts. Request a new reset code.");
    }

    const incomingHash = sha256(body.code);
    if (!hashesEqual(incomingHash, reset.codeHash)) {
      const nextAttempts = reset.attempts + 1;
      const locked = nextAttempts >= MAX_ATTEMPTS;
      await prisma.passwordReset.update({
        where: { id: reset.id },
        data: {
          attempts: nextAttempts,
          ...(locked ? { usedAt: new Date() } : {}),
        },
      });
      throw new AppError(
        400,
        locked
          ? "Too many failed attempts. Request a new reset code."
          : `Invalid reset code. ${MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`
      );
    }

    const newHash = await hashPassword(body.newPassword);
    const now = new Date();

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      }),
      prisma.passwordReset.update({
        where: { id: reset.id },
        data: { usedAt: now },
      }),
      prisma.session.deleteMany({
        where: { userId: user.id },
      }),
    ]);

    await logAudit({
      actorId: user.id,
      action: "PASSWORD_RESET_COMPLETED",
      entityType: "user",
      entityId: user.id,
    });

    return NextResponse.json({
      ok: true,
      message: "Password updated. You can now sign in with your new password.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}

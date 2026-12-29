import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { generateOtp, sha256 } from "@/lib/crypto";
import { logAudit } from "@/lib/auth";
import { getSmsProvider } from "@/lib/sms";
import { handleApiError } from "@/lib/errors";

const forgotSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
});

const RESET_TTL_MS = 15 * 60 * 1000;
const GENERIC_MESSAGE =
  "If an active account exists for that email, a 6-digit reset code has been sent.";

export async function POST(req: NextRequest) {
  try {
    const body = forgotSchema.parse(await req.json());
    const email = body.email.toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, phone: true, parentMobile: true, isActive: true },
    });

    if (user && user.isActive) {
      const code = generateOtp();
      const now = new Date();
      const expiresAt = new Date(now.getTime() + RESET_TTL_MS);

      await prisma.$transaction([
        prisma.passwordReset.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: now },
        }),
        prisma.passwordReset.create({
          data: {
            userId: user.id,
            codeHash: sha256(code),
            expiresAt,
          },
        }),
      ]);

      const destination = user.phone || user.parentMobile || user.email;
      await getSmsProvider().send(
        destination,
        `HostelHub password reset code for ${user.email}: ${code}. Valid for 15 minutes.`,
        "PASSWORD_RESET"
      );

      await logAudit({
        actorId: user.id,
        action: "PASSWORD_RESET_REQUESTED",
        entityType: "user",
        entityId: user.id,
      });
    }

    return NextResponse.json({ ok: true, message: GENERIC_MESSAGE });
  } catch (err) {
    return handleApiError(err);
  }
}

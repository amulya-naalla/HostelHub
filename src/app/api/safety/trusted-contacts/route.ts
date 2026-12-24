import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireApiUser();
    const contacts = await prisma.trustedContact.findMany({
      where: { studentId: user.id },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ contacts });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(6).max(20),
  relation: z.string().trim().min(2).max(40),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const count = await prisma.trustedContact.count({
      where: { studentId: user.id },
    });
    if (count >= 3) {
      throw new AppError(400, "Maximum of 3 trusted contacts allowed");
    }
    const body = createSchema.parse(await req.json());
    const contact = await prisma.trustedContact.create({
      data: {
        studentId: user.id,
        name: body.name,
        phone: body.phone,
        relation: body.relation,
      },
    });
    return NextResponse.json({ contact }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const id = req.nextUrl.searchParams.get("id");
    if (!id) throw new AppError(400, "id is required");

    const row = await prisma.trustedContact.findUnique({ where: { id } });
    if (!row || row.studentId !== user.id) {
      throw new AppError(404, "Contact not found");
    }
    await prisma.trustedContact.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

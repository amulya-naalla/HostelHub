import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError, AppError } from "@/lib/errors";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    if (user.role !== "STUDENT") {
      throw new AppError(403, "Only students can upvote complaints");
    }
    const { id } = await context.params;

    const complaint = await prisma.complaint.findUnique({ where: { id } });
    if (!complaint) throw new AppError(404, "Complaint not found");

    if (complaint.isPrivate && complaint.authorId !== user.id) {
      throw new AppError(403, "Cannot upvote a private complaint");
    }
    if (user.role === "STUDENT" && complaint.hostelId !== user.hostelId) {
      throw new AppError(403, "You can only upvote complaints in your hostel");
    }
    if (complaint.authorId === user.id) {
      throw new AppError(403, "You cannot upvote your own complaint");
    }

    const existing = await prisma.complaintUpvote.findUnique({
      where: { complaintId_userId: { complaintId: id, userId: user.id } },
    });

    let myUpvoted: boolean;
    if (existing) {
      await prisma.complaintUpvote.delete({ where: { id: existing.id } });
      myUpvoted = false;
    } else {
      await prisma.complaintUpvote.create({
        data: { complaintId: id, userId: user.id },
      });
      myUpvoted = true;
    }

    const upvoteCount = await prisma.complaintUpvote.count({
      where: { complaintId: id },
    });

    return NextResponse.json({ upvoteCount, myUpvoted });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "not", "are", "was", "has", "have", "in", "on", "at", "to", "of", "my", "is",
]);

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
    const category = req.nextUrl.searchParams.get("category") || "";

    if (q.length < 3) {
      return NextResponse.json({ matches: [] });
    }

    const keywords = q
      .split(/\W+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
      .slice(0, 6);

    if (keywords.length === 0) {
      return NextResponse.json({ matches: [] });
    }

    const candidates = await prisma.complaint.findMany({
      where: {
        isPrivate: false,
        status: { in: ["REPORTED", "PENDING", "ONGOING", "REOPENED"] },
        ...(user.hostelId ? { hostelId: user.hostelId } : {}),
        ...(category ? { category } : {}),
      },
      include: {
        upvotes: { select: { userId: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    });

    const matches = candidates
      .map((c) => {
        const hay = `${c.title} ${c.description}`.toLowerCase();
        const score = keywords.reduce((acc, kw) => acc + (hay.includes(kw) ? 1 : 0), 0);
        return {
          id: c.id,
          title: c.title,
          category: c.category,
          status: c.status,
          score,
          isMine: c.authorId === user.id,
          upvoteCount: c.upvotes.length,
          myUpvoted: c.upvotes.some((u) => u.userId === user.id),
        };
      })
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score || b.upvoteCount - a.upvoteCount)
      .slice(0, 4);

    return NextResponse.json({ matches });
  } catch (err) {
    return handleApiError(err);
  }
}

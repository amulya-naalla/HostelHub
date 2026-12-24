import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DEMO_MODE } from "@/lib/constants";

export async function GET() {
  if (!DEMO_MODE) {
    return NextResponse.json({ error: "Demo SMS simulator is disabled" }, { status: 404 });
  }
  const messages = await prisma.smsOutbox.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ messages });
}

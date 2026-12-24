import { NextRequest, NextResponse } from "next/server";
import { runScheduledChecks } from "@/lib/rules";

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const provided =
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    req.headers.get("x-cron-secret") ||
    req.nextUrl.searchParams.get("secret");

  if (!secret || provided !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await runScheduledChecks(new Date());
  return NextResponse.json({ ok: true, at: new Date().toISOString(), summary });
}

export async function GET(req: NextRequest) {
  return POST(req);
}

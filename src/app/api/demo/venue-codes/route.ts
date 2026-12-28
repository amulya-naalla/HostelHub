import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DEMO_MODE } from "@/lib/constants";
import { getIstDateString } from "@/lib/time";
import { runScheduledChecks } from "@/lib/rules";

// Venue display simulator — shows today's check-in codes like the screen at each venue.
// DEMO_MODE only; codes are never exposed to students in the real app.
export async function GET() {
  if (!DEMO_MODE) {
    return NextResponse.json({ error: "Venue display is disabled" }, { status: 404 });
  }
  await runScheduledChecks();
  const today = getIstDateString();
  const slots = await prisma.slot.findMany({
    where: { kind: "SPORT", date: today },
    orderBy: { startsAt: "asc" },
  });
  const units = await prisma.facilityUnit.findMany({
    where: { id: { in: [...new Set(slots.map((s) => s.resourceId))] } },
    include: { facility: { select: { name: true, sport: true } } },
  });
  const unitMap = new Map(units.map((u) => [u.id, u]));
  return NextResponse.json({
    date: today,
    slots: slots.map((s) => {
      const u = unitMap.get(s.resourceId);
      return {
        id: s.id,
        venue: u ? `${u.facility.name} · ${u.name}` : s.resourceId,
        sport: u?.facility.sport ?? null,
        label: s.label,
        startsAt: s.startsAt,
        checkInCode: s.checkInCode,
      };
    }),
  });
}

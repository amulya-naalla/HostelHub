import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DEMO_MODE } from "@/lib/constants";
import { runScheduledChecks } from "@/lib/rules";

// Venue display simulator — shows 1 check-in code per court/venue (like a plaque at each court).
// DEMO_MODE only; codes are never exposed to students in the real app.
export async function GET() {
  if (!DEMO_MODE) {
    return NextResponse.json({ error: "Venue display is disabled" }, { status: 404 });
  }
  await runScheduledChecks();

  const facilities = await prisma.facility.findMany({
    include: { units: { where: { active: true }, orderBy: { name: "asc" } } },
    orderBy: { name: "asc" },
  });

  const unitIds = facilities.flatMap((f) => f.units.map((u) => u.id));
  const codeRows = await prisma.slot.findMany({
    where: {
      kind: "SPORT",
      resourceId: { in: unitIds },
      checkInCode: { not: null },
    },
    select: { resourceId: true, checkInCode: true },
    orderBy: { startsAt: "asc" },
  });

  const unitCodeMap = new Map<string, string>();
  for (const row of codeRows) {
    if (row.checkInCode && !unitCodeMap.has(row.resourceId)) {
      unitCodeMap.set(row.resourceId, row.checkInCode);
    }
  }

  return NextResponse.json({
    venues: facilities.flatMap((f) =>
      f.units.map((u) => ({
        id: u.id,
        venue: `${f.name} · ${u.name}`,
        sport: f.sport,
        checkInCode: unitCodeMap.get(u.id) ?? null,
      }))
    ),
  });
}

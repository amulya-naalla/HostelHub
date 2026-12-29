import { prisma } from "./prisma";
import { getUserIdsByRole, notify } from "./engines/notify";
import { releaseBooking } from "./engines/reserve";
import { transition } from "./engines/transition";
import { getNumberSetting } from "./settings";
import { addDaysToDateString, getIstDateString, istToUtc } from "./time";
import { generateShortCode } from "./crypto";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MIN_MS = 60 * 1000;

/**
 * Idempotent sweep for expiry, overdue alerts, escalations, and no-shows.
 * Safe to run both on record reads AND via /api/cron/tick every 5 minutes.
 */
export async function runScheduledChecks(now: Date = new Date()) {
  const summary = {
    complaintsEscalatedWarden: 0,
    complaintsEscalatedAdmin: 0,
    complaintsAutoClosed: 0,
    outpassesExpired: 0,
    outpassesLateNotified: 0,
    safeArrivalReminded: 0,
    sosEscalated: 0,
    sportsNoShows: 0,
    visitorsExpired: 0,
  };

  // 1. Complaints not acknowledged in 24 h -> escalate to warden
  const unackedCutoff = new Date(now.getTime() - 24 * HOUR_MS);
  const unackedComplaints = await prisma.complaint.findMany({
    where: {
      status: "REPORTED",
      escalatedToWardenAt: null,
      createdAt: { lte: unackedCutoff },
    },
  });
  for (const c of unackedComplaints) {
    const res = await prisma.complaint.updateMany({
      where: { id: c.id, escalatedToWardenAt: null, status: "REPORTED" },
      data: { escalatedToWardenAt: now },
    });
    if (res.count > 0) {
      summary.complaintsEscalatedWarden++;
      const wardens = await getUserIdsByRole("WARDEN", c.hostelId);
      await notify(
        wardens,
        "COMPLAINT_ESCALATED_WARDEN",
        "Unacknowledged complaint (24h+)",
        `"${c.title}" has not been acknowledged in 24 hours.`,
        `/complaints/${c.id}`,
        "HIGH"
      );
    }
  }

  // 2. Complaints not resolved in 72 h -> escalate to admin
  const unresolvedCutoff = new Date(now.getTime() - 72 * HOUR_MS);
  const unresolvedComplaints = await prisma.complaint.findMany({
    where: {
      status: { in: ["REPORTED", "PENDING", "ONGOING", "REOPENED"] },
      escalatedToAdminAt: null,
      createdAt: { lte: unresolvedCutoff },
    },
  });
  for (const c of unresolvedComplaints) {
    const res = await prisma.complaint.updateMany({
      where: { id: c.id, escalatedToAdminAt: null },
      data: { escalatedToAdminAt: now },
    });
    if (res.count > 0) {
      summary.complaintsEscalatedAdmin++;
      const admins = await getUserIdsByRole("ADMIN");
      await notify(
        admins,
        "COMPLAINT_ESCALATED_ADMIN",
        "Overdue complaint (72h+)",
        `"${c.title}" has remained unresolved for over 72 hours.`,
        `/complaints/${c.id}`,
        "HIGH"
      );
    }
  }

  // 3. Resolved complaints silent for 3 days -> auto-close
  const autoCloseCutoff = new Date(now.getTime() - 3 * DAY_MS);
  const staleResolved = await prisma.complaint.findMany({
    where: {
      status: "RESOLVED",
      resolvedAt: { lte: autoCloseCutoff },
    },
  });
  for (const c of staleResolved) {
    try {
      await transition("complaint", c.id, "CLOSED", { id: "SYSTEM", role: "SYSTEM" }, {
        note: "Auto-closed after 3 days with no objection",
        extraData: { closedAt: now },
        notifyLink: `/complaints/${c.id}`,
      });
      summary.complaintsAutoClosed++;
    } catch {
      // Already transitioned
    }
  }

  // 4. Outpasses past expectedInAt before exit scan -> EXPIRED
  const expirableOutpasses = await prisma.outpass.findMany({
    where: {
      status: { in: ["AWAITING_PARENT", "PENDING_WARDEN", "APPROVED"] },
      expectedInAt: { lt: now },
    },
  });
  for (const o of expirableOutpasses) {
    try {
      await transition("outpass", o.id, "EXPIRED", { id: "SYSTEM", role: "SYSTEM" }, {
        note: "Outpass expired before exit scan",
        notifyLink: `/outpass/${o.id}`,
      });
      summary.outpassesExpired++;
    } catch {
      // Already transitioned
    }
  }

  // 5. Outpasses currently OUT and past expectedInAt -> late entry alert
  const lateOutpasses = await prisma.outpass.findMany({
    where: {
      status: "OUT",
      expectedInAt: { lt: now },
      lateNotifiedAt: null,
    },
    include: { student: { select: { name: true } } },
  });
  for (const o of lateOutpasses) {
    const res = await prisma.outpass.updateMany({
      where: { id: o.id, lateNotifiedAt: null, status: "OUT" },
      data: { late: true, lateNotifiedAt: now },
    });
    if (res.count > 0) {
      summary.outpassesLateNotified++;
      const wardens = await getUserIdsByRole("WARDEN", o.hostelId);
      await notify(
        [o.studentId, ...wardens],
        "OUTPASS_LATE",
        "Late Entry Alert",
        `${o.student.name} has not returned by the expected return time.`,
        `/outpass/${o.id}`,
        "URGENT"
      );
    }
  }

  // 6. Remind student once if OUT for 2h without tapping "I have reached"
  const safeArrivalCutoff = new Date(now.getTime() - 2 * HOUR_MS);
  const needArrivalReminder = await prisma.outpass.findMany({
    where: {
      status: "OUT",
      arrivedAt: null,
      safeArrivalRemindedAt: null,
      actualOutAt: { lte: safeArrivalCutoff },
    },
  });
  for (const o of needArrivalReminder) {
    const res = await prisma.outpass.updateMany({
      where: { id: o.id, safeArrivalRemindedAt: null, arrivedAt: null, status: "OUT" },
      data: { safeArrivalRemindedAt: now },
    });
    if (res.count > 0) {
      summary.safeArrivalReminded++;
      await notify(
        [o.studentId],
        "OUTPASS_SAFE_ARRIVAL_REMINDER",
        "Safe arrival reminder",
        "Please tap 'I have reached' in HostelHub to confirm your safe arrival.",
        `/outpass/${o.id}`,
        "HIGH"
      );
    }
  }

  // 7. SOS alerts not acknowledged in 2 minutes -> escalate to all security and admin
  const sosEscalateCutoff = new Date(now.getTime() - 2 * MIN_MS);
  const unackedSos = await prisma.sosAlert.findMany({
    where: {
      status: "ACTIVE",
      escalatedAt: null,
      createdAt: { lte: sosEscalateCutoff },
    },
    include: { student: { select: { name: true } }, hostel: { select: { name: true } } },
  });
  for (const s of unackedSos) {
    const res = await prisma.sosAlert.updateMany({
      where: { id: s.id, status: "ACTIVE", escalatedAt: null },
      data: { escalatedAt: now },
    });
    if (res.count > 0) {
      summary.sosEscalated++;
      const [sec, admins] = await Promise.all([
        getUserIdsByRole("SECURITY"),
        getUserIdsByRole("ADMIN"),
      ]);
      await notify(
        [...sec, ...admins],
        "SOS_ESCALATED",
        "URGENT: Unacknowledged SOS Alert",
        `SOS from ${s.student.name} (${s.hostel.name}) unacknowledged for >2 min!`,
        `/staff/security`,
        "URGENT"
      );
    }
  }

  // 8. Sports bookings not checked in within 15 minutes of start -> release & record NoShow
  const checkInCutoff = new Date(now.getTime() - 15 * MIN_MS);
  const missedBookings = await prisma.booking.findMany({
    where: {
      status: "BOOKED",
      slot: {
        kind: "SPORT",
        startsAt: { lte: checkInCutoff },
      },
    },
    include: { slot: true },
  });
  const blockDays = await getNumberSetting("sports_noshow_block_days", 7);
  for (const b of missedBookings) {
    try {
      await prisma.$transaction(async (tx) => {
        await releaseBooking(b.id, "NO_SHOW", { tx });
        await tx.noShow.create({
          data: {
            studentId: b.studentId,
            bookingId: b.id,
            slotId: b.slotId,
            at: now,
          },
        });
        const since30 = new Date(now.getTime() - 30 * DAY_MS);
        const count30 = await tx.noShow.count({
          where: {
            studentId: b.studentId,
            waivedAt: null,
            at: { gte: since30 },
          },
        });
        if (count30 >= 3) {
          await tx.user.update({
            where: { id: b.studentId },
            data: { sportsBlockedUntil: new Date(now.getTime() + blockDays * DAY_MS) },
          });
        }
      });
      summary.sportsNoShows++;
      await notify(
        [b.studentId],
        "SPORTS_NO_SHOW",
        "Sports booking marked no-show",
        `You did not check in within 15 minutes for ${b.slot.label ?? "your sports slot"}.`,
        "/sports",
        "HIGH"
      );
    } catch {
      // Already processed
    }
  }

  // 9. Visitors expired if expectedAt passed by 6h without check-in
  const visitorExpireCutoff = new Date(now.getTime() - 6 * HOUR_MS);
  const staleVisitors = await prisma.visitor.findMany({
    where: {
      status: { in: ["AWAITING_STUDENT", "PENDING_WARDEN", "APPROVED"] },
      expectedAt: { lt: visitorExpireCutoff },
    },
  });
  for (const v of staleVisitors) {
    try {
      await transition("visitor", v.id, "EXPIRED", { id: "SYSTEM", role: "SYSTEM" }, {
        note: "Visitor pass expired",
        notifyLink: "/safety",
      });
      summary.visitorsExpired++;
    } catch {
      // Already processed
    }
  }

  // 10. Self-heal sports slots: seed only covers a fixed window, so generate
  // 1-hour slots for today..+4 for any active unit that has none for that date.
  const sportHours = [6, 7, 8, 9, 16, 17, 18, 19, 20];
  const activeUnits = await prisma.facilityUnit.findMany({
    where: { active: true },
    include: {
      facility: {
        select: { name: true, sport: true, capacityPerUnit: true },
      },
    },
  });
  for (let d = 0; d <= 4; d++) {
    const dateStr = addDaysToDateString(getIstDateString(now), d);
    for (const unit of activeUnits) {
      const existingCodeRow = await prisma.slot.findFirst({
        where: { kind: "SPORT", resourceId: unit.id, checkInCode: { not: null } },
        select: { checkInCode: true },
        orderBy: { startsAt: "asc" },
      });
      const unitCode = existingCodeRow?.checkInCode ?? generateShortCode(6);

      const existing = await prisma.slot.count({
        where: { kind: "SPORT", resourceId: unit.id, date: dateStr },
      });
      if (existing > 0) continue;
      await prisma.slot.createMany({
        data: sportHours.map((h) => ({
          kind: "SPORT",
          resourceId: unit.id,
          label: `${unit.facility.sport} · ${unit.name}`,
          date: dateStr,
          startsAt: istToUtc(dateStr, h, 0),
          endsAt: istToUtc(dateStr, h + 1, 0),
          capacity: unit.facility.capacityPerUnit,
          checkInCode: unitCode,
        })),
      });
    }
  }

  return summary;
}

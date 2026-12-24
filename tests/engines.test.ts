import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { reserve, releaseBooking, switchBooking } from "@/lib/engines/reserve";
import { transition } from "@/lib/engines/transition";
import { notify } from "@/lib/engines/notify";

describe("Shared Engines (Section 4)", () => {
  let hostelId: string;
  let messId: string;
  let studentIds: string[] = [];
  let adminId: string;
  let wardenId: string;
  let createdSlotIds: string[] = [];

  beforeAll(async () => {
    const hostel = await prisma.hostel.findFirstOrThrow();
    const mess = await prisma.mess.findFirstOrThrow();
    const students = await prisma.user.findMany({
      where: { role: "STUDENT" },
      take: 20,
    });
    const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } });
    const warden = await prisma.user.findFirstOrThrow({ where: { role: "WARDEN" } });
    hostelId = hostel.id;
    messId = mess.id;
    studentIds = students.map((s) => s.id);
    adminId = admin.id;
    wardenId = warden.id;
  });

  afterAll(async () => {
    if (createdSlotIds.length > 0) {
      await prisma.booking.deleteMany({ where: { slotId: { in: createdSlotIds } } });
      await prisma.slot.deleteMany({ where: { id: { in: createdSlotIds } } });
    }
  });

  it("allows EXACTLY 1 success out of 20 parallel requests for the last mess place", async () => {
    const slot = await prisma.slot.create({
      data: {
        kind: "MESS_MONTHLY",
        resourceId: messId,
        label: "Race Test Slot",
        date: "2099-01",
        startsAt: new Date("2099-01-01T00:00:00Z"),
        endsAt: new Date("2099-01-31T00:00:00Z"),
        capacity: 1,
        bookedCount: 0,
      },
    });
    createdSlotIds.push(slot.id);

    const results = await Promise.allSettled(
      studentIds.map((sid) => reserve(slot.id, sid, `mess:race:${sid}:2099-01`))
    );

    const successes = results.filter((r) => r.status === "fulfilled");
    const failures = results.filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(19);

    const refreshed = await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } });
    expect(refreshed.bookedCount).toBe(1);
  });

  it("releases booking, clears exclusiveKey to NULL, and supports atomic switch", async () => {
    const slotA = await prisma.slot.create({
      data: {
        kind: "SPORT",
        resourceId: "test-unit-a",
        label: "Switch A",
        date: "2099-02-01",
        startsAt: new Date("2099-02-01T10:00:00Z"),
        endsAt: new Date("2099-02-01T11:00:00Z"),
        capacity: 1,
        bookedCount: 0,
      },
    });
    const slotB = await prisma.slot.create({
      data: {
        kind: "SPORT",
        resourceId: "test-unit-b",
        label: "Switch B",
        date: "2099-02-01",
        startsAt: new Date("2099-02-01T10:00:00Z"),
        endsAt: new Date("2099-02-01T11:00:00Z"),
        capacity: 1,
        bookedCount: 0,
      },
    });
    createdSlotIds.push(slotA.id, slotB.id);

    const key = `sport:test:${studentIds[0]}:2099-02-01T10`;
    const first = await reserve(slotA.id, studentIds[0], key);

    // Double booking same exclusiveKey must fail
    await expect(reserve(slotB.id, studentIds[0], key)).rejects.toThrow();

    // Atomic switch releases A and reserves B
    const switched = await switchBooking(first.id, slotB.id, studentIds[0], key);
    expect(switched.slotId).toBe(slotB.id);

    const oldBooking = await prisma.booking.findUniqueOrThrow({ where: { id: first.id } });
    expect(oldBooking.status).toBe("CANCELLED");
    expect(oldBooking.exclusiveKey).toBeNull();

    const refA = await prisma.slot.findUniqueOrThrow({ where: { id: slotA.id } });
    const refB = await prisma.slot.findUniqueOrThrow({ where: { id: slotB.id } });
    expect(refA.bookedCount).toBe(0);
    expect(refB.bookedCount).toBe(1);

    // Release clears exclusiveKey so slotB can be rebooked
    await releaseBooking(switched.id, "CANCELLED");
    const refBAfter = await prisma.slot.findUniqueOrThrow({ where: { id: slotB.id } });
    expect(refBAfter.bookedCount).toBe(0);
  });

  it("blocks unauthorized transitions and records StatusEvent + AuditLog on override", async () => {
    const complaint = await prisma.complaint.create({
      data: {
        authorId: studentIds[0],
        hostelId,
        category: "electrical",
        title: "Test transition complaint",
        description: "Testing state machine role enforcement",
        status: "REPORTED",
        assigneeRole: "MAINTENANCE",
      },
    });

    try {
      // Student cannot acknowledge or resolve their own complaint
      await expect(
        transition("complaint", complaint.id, "RESOLVED", {
          id: studentIds[0],
          role: "STUDENT",
        })
      ).rejects.toMatchObject({ status: 409 });

      // Warden rejecting without a note must fail with 400
      await expect(
        transition("complaint", complaint.id, "REJECTED", {
          id: wardenId,
          role: "WARDEN",
        })
      ).rejects.toMatchObject({ status: 400 });

      // Admin override succeeds and logs audit event
      await transition("complaint", complaint.id, "CLOSED", {
        id: adminId,
        role: "ADMIN",
      }, {
        adminOverrideReason: "Resolved off-platform during test",
      });

      const updated = await prisma.complaint.findUniqueOrThrow({ where: { id: complaint.id } });
      expect(updated.status).toBe("CLOSED");

      const events = await prisma.statusEvent.findMany({
        where: { entityType: "complaint", entityId: complaint.id },
      });
      expect(events.length).toBe(1);

      const audits = await prisma.auditLog.findMany({
        where: { entityType: "complaint", entityId: complaint.id },
      });
      expect(audits.length).toBe(1);
    } finally {
      await prisma.statusEvent.deleteMany({ where: { entityId: complaint.id } });
      await prisma.auditLog.deleteMany({ where: { entityId: complaint.id } });
      await prisma.complaint.deleteMany({ where: { id: complaint.id } });
    }
  });

  it("writes in-app notification without throwing even without push keys", async () => {
    await expect(
      notify([studentIds[0]], "TEST_NOTIFY", "Hello", "Test body", "/dashboard")
    ).resolves.toBeUndefined();

    const row = await prisma.notification.findFirst({
      where: { userId: studentIds[0], type: "TEST_NOTIFY" },
    });
    expect(row).not.toBeNull();
    if (row) await prisma.notification.delete({ where: { id: row.id } });
  });
});

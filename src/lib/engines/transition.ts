import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { type Role } from "@/lib/constants";
import { notify, getUserIdsByRole, type NotificationPriority } from "./notify";

export type EntityType =
  | "complaint"
  | "outpass"
  | "laundry"
  | "visitor"
  | "sos"
  | "nightRequest"
  | "incident";

export interface TransitionActor {
  id: string;
  role: Role | "SYSTEM";
  name?: string;
  hostelId?: string | null;
}

interface Rule {
  from: string[];
  to: string;
  roles: (Role | "SYSTEM" | "OWNER")[];
  requireNote?: boolean;
}

const RULES: Record<EntityType, Rule[]> = {
  complaint: [
    { from: ["REPORTED"], to: "PENDING", roles: ["MAINTENANCE", "MESS_STAFF", "LAUNDRY_STAFF", "WARDEN", "ADMIN"] },
    { from: ["REPORTED", "PENDING", "REOPENED"], to: "ONGOING", roles: ["MAINTENANCE", "MESS_STAFF", "LAUNDRY_STAFF", "WARDEN", "ADMIN"] },
    { from: ["PENDING", "ONGOING", "REOPENED"], to: "RESOLVED", roles: ["MAINTENANCE", "MESS_STAFF", "LAUNDRY_STAFF", "WARDEN", "ADMIN"] },
    { from: ["RESOLVED"], to: "CLOSED", roles: ["OWNER", "ADMIN", "SYSTEM"] },
    { from: ["RESOLVED"], to: "REOPENED", roles: ["OWNER", "ADMIN"], requireNote: true },
    { from: ["REPORTED", "PENDING", "ONGOING", "REOPENED"], to: "REJECTED", roles: ["MAINTENANCE", "MESS_STAFF", "LAUNDRY_STAFF", "WARDEN", "ADMIN"], requireNote: true },
  ],
  outpass: [
    { from: ["AWAITING_PARENT"], to: "PENDING_WARDEN", roles: ["OWNER", "ADMIN"] },
    { from: ["PENDING_WARDEN"], to: "APPROVED", roles: ["WARDEN", "ADMIN"] },
    { from: ["PENDING_WARDEN"], to: "REJECTED", roles: ["WARDEN", "ADMIN"], requireNote: true },
    { from: ["AWAITING_PARENT", "PENDING_WARDEN", "APPROVED"], to: "CANCELLED", roles: ["OWNER", "ADMIN"] },
    { from: ["APPROVED"], to: "OUT", roles: ["SECURITY", "ADMIN"] },
    { from: ["OUT"], to: "RETURNED", roles: ["SECURITY", "ADMIN"] },
    { from: ["AWAITING_PARENT", "PENDING_WARDEN", "APPROVED"], to: "EXPIRED", roles: ["SYSTEM", "ADMIN"] },
  ],
  laundry: [
    { from: ["PLACED"], to: "CONFIRMED", roles: ["LAUNDRY_STAFF", "ADMIN"] },
    { from: ["CONFIRMED"], to: "PICKED_UP", roles: ["LAUNDRY_STAFF", "ADMIN"] },
    { from: ["PICKED_UP"], to: "WASHING", roles: ["LAUNDRY_STAFF", "ADMIN"] },
    { from: ["PICKED_UP", "WASHING"], to: "DRYING", roles: ["LAUNDRY_STAFF", "ADMIN"] },
    { from: ["PICKED_UP", "WASHING", "DRYING"], to: "IRONING", roles: ["LAUNDRY_STAFF", "ADMIN"] },
    { from: ["PICKED_UP", "WASHING", "DRYING", "IRONING"], to: "QUALITY_CHECK", roles: ["LAUNDRY_STAFF", "ADMIN"] },
    { from: ["QUALITY_CHECK"], to: "OUT_FOR_DELIVERY", roles: ["LAUNDRY_STAFF", "ADMIN"] },
    { from: ["OUT_FOR_DELIVERY"], to: "DELIVERED", roles: ["LAUNDRY_STAFF", "OWNER", "ADMIN"] },
    { from: ["PLACED", "CONFIRMED"], to: "CANCELLED", roles: ["OWNER", "LAUNDRY_STAFF", "ADMIN"] },
  ],
  visitor: [
    { from: ["AWAITING_STUDENT"], to: "PENDING_WARDEN", roles: ["OWNER", "ADMIN"] },
    { from: ["AWAITING_STUDENT"], to: "REJECTED", roles: ["OWNER", "ADMIN"], requireNote: false },
    { from: ["PENDING_WARDEN"], to: "APPROVED", roles: ["WARDEN", "ADMIN"] },
    { from: ["PENDING_WARDEN"], to: "REJECTED", roles: ["WARDEN", "ADMIN"], requireNote: true },
    { from: ["AWAITING_STUDENT", "PENDING_WARDEN", "APPROVED"], to: "CANCELLED", roles: ["OWNER", "ADMIN"] },
    { from: ["APPROVED"], to: "IN", roles: ["SECURITY", "ADMIN"] },
    { from: ["IN"], to: "OUT", roles: ["SECURITY", "ADMIN"] },
    { from: ["AWAITING_STUDENT", "PENDING_WARDEN", "APPROVED"], to: "EXPIRED", roles: ["SYSTEM", "ADMIN"] },
  ],
  sos: [
    { from: ["ACTIVE"], to: "ACKNOWLEDGED", roles: ["WARDEN", "SECURITY", "ADMIN"] },
    { from: ["ACTIVE", "ACKNOWLEDGED"], to: "RESOLVED", roles: ["WARDEN", "SECURITY", "ADMIN"] },
  ],
  nightRequest: [
    { from: ["REQUESTED"], to: "ACCEPTED", roles: ["SECURITY", "ADMIN"] },
    { from: ["ACCEPTED"], to: "COMPLETED", roles: ["SECURITY", "ADMIN"] },
    { from: ["REQUESTED", "ACCEPTED"], to: "CANCELLED", roles: ["OWNER", "SECURITY", "ADMIN"] },
  ],
  incident: [
    { from: ["REPORTED"], to: "UNDER_REVIEW", roles: ["WARDEN", "SECURITY", "ADMIN"] },
    { from: ["REPORTED", "UNDER_REVIEW"], to: "RESOLVED", roles: ["WARDEN", "SECURITY", "ADMIN"] },
  ],
};

export interface TransitionOptions {
  note?: string | null;
  extraData?: Record<string, unknown>;
  notifyUserIds?: string[];
  notifyTitle?: string;
  notifyBody?: string;
  notifyLink?: string;
  notifyPriority?: NotificationPriority;
  isOwner?: boolean;
  /** Override reason required when Admin bypasses standard rules */
  adminOverrideReason?: string;
}

/**
 * Shared state transition engine (Section 4.1).
 * Verifies role permission, performs compare-and-swap update on expected status,
 * records StatusEvent, and calls notify().
 */
export async function transition(
  entity: EntityType,
  id: string,
  toStatus: string,
  actor: TransitionActor,
  options: TransitionOptions = {}
) {
  const note = options.note?.trim() || null;

  const result = await prisma.$transaction(async (tx) => {
    let currentStatus: string;
    let ownerId: string | null = null;
    let hostelId: string | null = null;
    let titleLabel: string = entity;

    switch (entity) {
      case "complaint": {
        const row = await tx.complaint.findUnique({ where: { id } });
        if (!row) throw new AppError(404, "Complaint not found");
        currentStatus = row.status;
        ownerId = row.authorId;
        hostelId = row.hostelId;
        titleLabel = `Complaint: ${row.title}`;
        break;
      }
      case "outpass": {
        const row = await tx.outpass.findUnique({ where: { id } });
        if (!row) throw new AppError(404, "Outpass not found");
        currentStatus = row.status;
        ownerId = row.studentId;
        hostelId = row.hostelId;
        titleLabel = "Outpass";
        break;
      }
      case "laundry": {
        const row = await tx.laundryOrder.findUnique({ where: { id } });
        if (!row) throw new AppError(404, "Laundry order not found");
        currentStatus = row.status;
        ownerId = row.studentId;
        hostelId = row.hostelId;
        titleLabel = `Laundry ${row.orderCode}`;
        break;
      }
      case "visitor": {
        const row = await tx.visitor.findUnique({ where: { id } });
        if (!row) throw new AppError(404, "Visitor pass not found");
        currentStatus = row.status;
        ownerId = row.studentId;
        hostelId = row.hostelId;
        titleLabel = `Visitor: ${row.visitorName}`;
        break;
      }
      case "sos": {
        const row = await tx.sosAlert.findUnique({ where: { id } });
        if (!row) throw new AppError(404, "SOS Alert not found");
        currentStatus = row.status;
        ownerId = row.studentId;
        hostelId = row.hostelId;
        titleLabel = "SOS Alert";
        break;
      }
      case "nightRequest": {
        const row = await tx.nightRequest.findUnique({ where: { id } });
        if (!row) throw new AppError(404, "Night request not found");
        currentStatus = row.status;
        ownerId = row.studentId;
        hostelId = row.hostelId;
        titleLabel = `Night Request: ${row.type}`;
        break;
      }
      case "incident": {
        const row = await tx.incident.findUnique({ where: { id } });
        if (!row) throw new AppError(404, "Incident report not found");
        currentStatus = row.status;
        ownerId = row.reporterId;
        hostelId = row.hostelId;
        titleLabel = `Incident: ${row.title}`;
        break;
      }
    }

    const isOwner = options.isOwner ?? (ownerId !== null && ownerId === actor.id);
    const matchingRule = RULES[entity].find(
      (r) => r.from.includes(currentStatus) && r.to === toStatus
    );

    const isAdminOverride =
      actor.role === "ADMIN" && Boolean(options.adminOverrideReason?.trim());

    if (!matchingRule && !isAdminOverride) {
      throw new AppError(
        409,
        `Cannot transition ${entity} from ${currentStatus} to ${toStatus}`
      );
    }

    if (matchingRule && !isAdminOverride) {
      const roleAllowed =
        matchingRule.roles.includes(actor.role) ||
        (matchingRule.roles.includes("OWNER") && isOwner);
      if (!roleAllowed) {
        throw new AppError(
          403,
          `Role ${actor.role} cannot transition ${entity} to ${toStatus}`
        );
      }
      if (matchingRule.requireNote && !note) {
        throw new AppError(400, "A reason/note is required for this status change");
      }
    }

    const updateData = { status: toStatus, ...(options.extraData ?? {}) };
    let count = 0;

    switch (entity) {
      case "complaint": {
        const res = await tx.complaint.updateMany({
          where: { id, status: currentStatus },
          data: updateData,
        });
        count = res.count;
        break;
      }
      case "outpass": {
        const res = await tx.outpass.updateMany({
          where: { id, status: currentStatus },
          data: updateData,
        });
        count = res.count;
        break;
      }
      case "laundry": {
        const res = await tx.laundryOrder.updateMany({
          where: { id, status: currentStatus },
          data: updateData,
        });
        count = res.count;
        break;
      }
      case "visitor": {
        const res = await tx.visitor.updateMany({
          where: { id, status: currentStatus },
          data: updateData,
        });
        count = res.count;
        break;
      }
      case "sos": {
        const res = await tx.sosAlert.updateMany({
          where: { id, status: currentStatus },
          data: updateData,
        });
        count = res.count;
        break;
      }
      case "nightRequest": {
        const res = await tx.nightRequest.updateMany({
          where: { id, status: currentStatus },
          data: updateData,
        });
        count = res.count;
        break;
      }
      case "incident": {
        const res = await tx.incident.updateMany({
          where: { id, status: currentStatus },
          data: updateData,
        });
        count = res.count;
        break;
      }
    }

    if (count === 0) {
      throw new AppError(409, "Record was modified by another request. Please refresh.");
    }

    const eventNote = isAdminOverride
      ? `[ADMIN OVERRIDE: ${options.adminOverrideReason}] ${note ?? ""}`.trim()
      : note;

    await tx.statusEvent.create({
      data: {
        entityType: entity,
        entityId: id,
        fromStatus: currentStatus,
        toStatus,
        actorId: actor.role === "SYSTEM" ? null : actor.id,
        note: eventNote,
      },
    });

    if (isAdminOverride && actor.role === "ADMIN") {
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "ADMIN_STATUS_OVERRIDE",
          entityType: entity,
          entityId: id,
          reason: options.adminOverrideReason!,
          detailsJson: JSON.stringify({ fromStatus: currentStatus, toStatus, note }),
        },
      });
    }

    return { currentStatus, ownerId, hostelId, titleLabel };
  });

  // Notify outside the DB transaction so push delivery never blocks/rolls back DB
  const recipients =
    options.notifyUserIds ??
    (result.ownerId && result.ownerId !== actor.id ? [result.ownerId] : []);

  if (recipients.length > 0) {
    const title = options.notifyTitle ?? `${result.titleLabel} updated`;
    const body =
      options.notifyBody ??
      `Status changed from ${result.currentStatus} to ${toStatus}${note ? `: ${note}` : ""}`;
    await notify(
      recipients,
      `${entity.toUpperCase()}_${toStatus}`,
      title,
      body,
      options.notifyLink,
      options.notifyPriority ?? "NORMAL"
    );
  }

  return result;
}

export async function getStaffRecipientsForHostel(
  roles: Role[],
  hostelId?: string | null
): Promise<string[]> {
  const lists = await Promise.all(roles.map((r) => getUserIdsByRole(r, hostelId)));
  return Array.from(new Set(lists.flat()));
}

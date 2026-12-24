import webpush from "web-push";
import { prisma } from "@/lib/prisma";

export type NotificationPriority = "NORMAL" | "HIGH" | "URGENT";

let vapidConfigured = false;

function ensureVapid() {
  if (vapidConfigured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:hcu-demo@iith.local";
  if (pub && priv) {
    try {
      webpush.setVapidDetails(subject, pub, priv);
      vapidConfigured = true;
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Shared notification engine (Section 4.3).
 * Writes in-app Notification rows and attempts Web Push delivery.
 * A push failure NEVER throws or fails the main action.
 */
export async function notify(
  userIds: string[],
  type: string,
  title: string,
  body: string,
  link?: string | null,
  priority: NotificationPriority = "NORMAL"
): Promise<void> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  await prisma.notification.createMany({
    data: uniqueIds.map((userId) => ({
      userId,
      type,
      title,
      body,
      link: link ?? null,
      priority,
    })),
  });

  if (!ensureVapid()) return;

  try {
    const subs = await prisma.pushSubscription.findMany({
      where: { userId: { in: uniqueIds } },
    });
    const payload = JSON.stringify({ title, body, link: link ?? "/", type, priority });
    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload
          );
        } catch (err: unknown) {
          const status = (err as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            await prisma.pushSubscription.deleteMany({ where: { id: sub.id } });
          }
        }
      })
    );
  } catch {
    // Push delivery failure must never break the caller
  }
}

export async function getUserIdsByRole(role: string, hostelId?: string | null): Promise<string[]> {
  const where: Record<string, unknown> = { role, isActive: true };
  if (hostelId && role === "WARDEN") {
    where.hostelId = hostelId;
  }
  const users = await prisma.user.findMany({ where, select: { id: true } });
  return users.map((u) => u.id);
}

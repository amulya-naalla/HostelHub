import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { randomToken, sha256 } from "./crypto";
import { AppError } from "./errors";
import { type Role } from "./constants";

export const SESSION_COOKIE_NAME = "hh_session";
const SESSION_TTL_DAYS = 7;

export interface AuthUser {
  id: string;
  role: Role;
  name: string;
  email: string;
  hostelId: string | null;
  hostelName: string | null;
  roomNo: string | null;
  rollNo: string | null;
  photoUrl: string | null;
  parentMobile: string | null;
  phone: string | null;
  messId: string | null;
  messName: string | null;
  maintenanceCategory: string | null;
  mutedUntil: Date | null;
  sportsBlockedUntil: Date | null;
}

function isCookieSecure(): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  return process.env.NODE_ENV === "production";
}

export async function createSession(userId: string): Promise<string> {
  const token = randomToken(32);
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isCookieSecure(),
    path: "/",
    expires: expiresAt,
  });

  return token;
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await prisma.session.deleteMany({
      where: { tokenHash: sha256(token) },
    });
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: {
      user: {
        include: {
          hostel: { select: { name: true } },
          mess: { select: { name: true } },
        },
      },
    },
  });

  if (!session || session.expiresAt.getTime() < Date.now() || !session.user.isActive) {
    return null;
  }

  const u = session.user;
  return {
    id: u.id,
    role: u.role as Role,
    name: u.name,
    email: u.email,
    hostelId: u.hostelId,
    hostelName: u.hostel?.name ?? null,
    roomNo: u.roomNo,
    rollNo: u.rollNo,
    photoUrl: u.photoUrl,
    parentMobile: u.parentMobile,
    phone: u.phone,
    messId: u.messId,
    messName: u.mess?.name ?? null,
    maintenanceCategory: u.maintenanceCategory,
    mutedUntil: u.mutedUntil,
    sportsBlockedUntil: u.sportsBlockedUntil,
  };
}

/**
 * For Server Components / pages: redirects to /login if unauthenticated.
 */
export async function requirePageUser(allowedRoles?: Role[]): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (allowedRoles && !allowedRoles.includes(user.role) && user.role !== "ADMIN") {
    redirect("/dashboard");
  }
  return user;
}

/**
 * For API route handlers: throws 401/403 AppError.
 */
export async function requireApiUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AppError(401, "Authentication required");
  }
  return user;
}

export async function requireApiRole(allowedRoles: Role[]): Promise<AuthUser> {
  const user = await requireApiUser();
  if (!allowedRoles.includes(user.role)) {
    throw new AppError(403, "You do not have permission to perform this action");
  }
  return user;
}

export function assertSameHostelOrAdmin(user: AuthUser, hostelId: string | null | undefined) {
  if (user.role === "ADMIN" || user.role === "SECURITY") return;
  if (user.role === "WARDEN" && user.hostelId && user.hostelId === hostelId) return;
  throw new AppError(403, "Access denied for this hostel");
}

export async function logAudit(params: {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  reason?: string | null;
  details?: Record<string, unknown>;
}) {
  await prisma.auditLog.create({
    data: {
      actorId: params.actorId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      reason: params.reason ?? null,
      detailsJson: params.details ? JSON.stringify(params.details) : null,
    },
  });
}

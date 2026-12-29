import type { NextFunction, Request, Response } from "express";
import { query } from "../config/db";
import { sha256 } from "../utils/crypto";
import { AppError } from "./errorHandler";

export type UserRole =
  | "STUDENT"
  | "WARDEN"
  | "SECURITY"
  | "MESS_STAFF"
  | "LAUNDRY_STAFF"
  | "MAINTENANCE"
  | "ADMIN";

export interface AuthUser {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  phone: string | null;
  hostelId: string | null;
  messId: string | null;
  rollNo: string | null;
  roomNo: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const SESSION_COOKIE_NAME = "hh_session";

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME];
    if (!token) {
      throw new AppError(401, "Authentication required", "UNAUTHORIZED");
    }

    const tokenHash = sha256(token);
    const { rows } = await query<{
      id: string;
      role: UserRole;
      name: string;
      email: string;
      phone: string | null;
      is_active: boolean;
      sp_hostel_id: string | null;
      sp_mess_id: string | null;
      roll_no: string | null;
      room_no: string | null;
      sa_hostel_id: string | null;
      sa_mess_id: string | null;
    }>(
      `SELECT u.id, u.role, u.name, u.email, u.phone, u.is_active,
              sp.hostel_id AS sp_hostel_id, sp.mess_id AS sp_mess_id, sp.roll_no, sp.room_no,
              sa.hostel_id AS sa_hostel_id, sa.mess_id AS sa_mess_id
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN staff_assignments sa ON sa.user_id = u.id AND sa.is_primary = TRUE
       WHERE s.token_hash = $1 AND s.expires_at > NOW()
       LIMIT 1`,
      [tokenHash]
    );

    const row = rows[0];
    if (!row || !row.is_active) {
      throw new AppError(401, "Invalid or expired session", "UNAUTHORIZED");
    }

    req.user = {
      id: row.id,
      role: row.role,
      name: row.name,
      email: row.email,
      phone: row.phone,
      hostelId: row.sp_hostel_id ?? row.sa_hostel_id,
      messId: row.sp_mess_id ?? row.sa_mess_id,
      rollNo: row.roll_no,
      roomNo: row.room_no,
    };
    next();
  } catch (err) {
    next(err);
  }
}

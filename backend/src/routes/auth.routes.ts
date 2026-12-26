import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query, withTransaction } from "../config/db";
import { env } from "../config/env";
import { randomToken, sha256 } from "../utils/crypto";
import { requireAuth, SESSION_COOKIE_NAME } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { AppError } from "../middleware/errorHandler";

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const registerStudentSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().min(8).max(20).optional(),
  hostelId: z.string().uuid(),
  messId: z.string().uuid().optional(),
  rollNo: z.string().min(2).max(40),
  roomNo: z.string().min(1).max(20),
  parentMobile: z.string().min(8).max(20),
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const { rows } = await query<{
      id: string;
      role: string;
      name: string;
      email: string;
      password_hash: string;
      is_active: boolean;
    }>(
      "SELECT id, role, name, email, password_hash, is_active FROM users WHERE email = $1",
      [email.toLowerCase()]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
    }

    const rawToken = randomToken(32);
    const tokenHash = sha256(rawToken);
    const expiresAt = new Date(
      Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
    );

    await query(
      "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
      [user.id, tokenHash, expiresAt]
    );

    res.cookie(SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: env.COOKIE_SECURE,
      path: "/",
      expires: expiresAt,
    });

    res.json({
      user: { id: user.id, role: user.role, name: user.name, email: user.email },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", async (req, res, next) => {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME];
    if (token) {
      await query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post(
  "/register-student",
  requireAuth,
  requireRole("ADMIN", "WARDEN"),
  async (req, res, next) => {
    try {
      const data = registerStudentSchema.parse(req.body);
      const hash = await bcrypt.hash(data.password, 10);

      const userId = await withTransaction(async (client) => {
        const uRes = await client.query<{ id: string }>(
          `INSERT INTO users (role, name, email, password_hash, phone)
           VALUES ('STUDENT', $1, $2, $3, $4)
           RETURNING id`,
          [data.name, data.email.toLowerCase(), hash, data.phone ?? null]
        );
        const id = uRes.rows[0].id;
        await client.query(
          `INSERT INTO student_profiles (user_id, hostel_id, mess_id, roll_no, room_no, parent_mobile)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            id,
            data.hostelId,
            data.messId ?? null,
            data.rollNo,
            data.roomNo,
            data.parentMobile,
          ]
        );
        return id;
      });

      res.status(201).json({ id: userId });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

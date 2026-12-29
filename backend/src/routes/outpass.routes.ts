import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../config/db";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { AppError } from "../middleware/errorHandler";
import { encryptText, generateOtp, randomToken, sha256 } from "../utils/crypto";
import { createNotification, notifyHostelStaff } from "../services/notification.service";

const router = Router();
router.use(requireAuth);

const createOutpassSchema = z.object({
  outAt: z.string().datetime(),
  expectedInAt: z.string().datetime(),
  reason: z.string().min(3).max(500),
  destination: z.string().min(2).max(255),
  mealsPausedForTrip: z.boolean().optional(),
});

router.get("/", async (req, res, next) => {
  try {
    const user = req.user!;
    if (user.role === "STUDENT") {
      const { rows } = await query(
        `SELECT * FROM outpasses WHERE student_id = $1 ORDER BY created_at DESC`,
        [user.id]
      );
      res.json({ outpasses: rows });
      return;
    }

    const { rows } = await query(
      `SELECT o.*, u.name AS student_name, sp.roll_no, sp.room_no
       FROM outpasses o
       JOIN users u ON u.id = o.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = o.student_id
       WHERE ($1::uuid IS NULL OR o.hostel_id = $1)
       ORDER BY o.created_at DESC`,
      [user.role === "ADMIN" || user.role === "SECURITY" ? null : user.hostelId]
    );
    res.json({ outpasses: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const user = req.user!;
    if (!user.hostelId) {
      throw new AppError(400, "Student hostel profile missing");
    }
    const data = createOutpassSchema.parse(req.body);

    const activeCheck = await query(
      `SELECT id FROM outpasses
       WHERE student_id = $1
         AND status IN ('AWAITING_PARENT', 'PENDING_WARDEN', 'APPROVED', 'EXITED')
       LIMIT 1`,
      [user.id]
    );
    if (activeCheck.rows.length > 0) {
      throw new AppError(409, "You already have an active outpass");
    }

    const otp = generateOtp();
    const otpHash = sha256(otp);
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const outpass = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO outpasses
         (student_id, hostel_id, out_at, expected_in_at, reason, destination,
          otp_hash, otp_expires_at, meals_paused_for_trip)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          user.id,
          user.hostelId,
          data.outAt,
          data.expectedInAt,
          data.reason,
          data.destination,
          otpHash,
          otpExpiresAt,
          Boolean(data.mealsPausedForTrip),
        ]
      );
      await client.query(
        `INSERT INTO status_events (entity_type, entity_id, to_status, actor_id)
         VALUES ('OUTPASS', $1, 'AWAITING_PARENT', $2)`,
        [rows[0].id, user.id]
      );
      return rows[0];
    });

    res.status(201).json({ outpass, demoOtp: otp });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/verify-otp", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const { otp } = z.object({ otp: z.string().length(6) }).parse(req.body);
    const user = req.user!;

    const updated = await withTransaction(async (client) => {
      const { rows } = await client.query<{
        id: string;
        hostel_id: string;
        status: string;
        otp_hash: string;
        otp_expires_at: Date;
        otp_attempts: number;
        otp_locked: boolean;
      }>(
        `SELECT * FROM outpasses WHERE id = $1 AND student_id = $2 FOR UPDATE`,
        [req.params.id, user.id]
      );
      const op = rows[0];
      if (!op) throw new AppError(404, "Outpass not found");
      if (op.status !== "AWAITING_PARENT") {
        throw new AppError(400, "Outpass is not awaiting parent OTP");
      }
      if (op.otp_locked) {
        throw new AppError(423, "OTP locked due to too many failed attempts");
      }
      if (new Date() > new Date(op.otp_expires_at)) {
        throw new AppError(400, "OTP has expired");
      }

      if (sha256(otp) !== op.otp_hash) {
        const nextAttempts = op.otp_attempts + 1;
        await client.query(
          `UPDATE outpasses SET otp_attempts = $1, otp_locked = $2 WHERE id = $3`,
          [nextAttempts, nextAttempts >= 5, op.id]
        );
        throw new AppError(400, "Invalid OTP");
      }

      const resUp = await client.query(
        `UPDATE outpasses SET status = 'PENDING_WARDEN', updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [op.id]
      );
      await client.query(
        `INSERT INTO status_events (entity_type, entity_id, from_status, to_status, actor_id)
         VALUES ('OUTPASS', $1, 'AWAITING_PARENT', 'PENDING_WARDEN', $2)`,
        [op.id, user.id]
      );
      await notifyHostelStaff(
        op.hostel_id,
        ["WARDEN"],
        {
          type: "OUTPASS",
          title: "New Outpass Pending Approval",
          body: `${user.name} submitted an outpass request.`,
          link: "/staff/warden",
        },
        client
      );
      return resUp.rows[0];
    });

    res.json({ outpass: updated });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/:id/decision",
  requireRole("WARDEN", "ADMIN"),
  async (req, res, next) => {
    try {
      const { decision, note } = z
        .object({
          decision: z.enum(["APPROVE", "REJECT"]),
          note: z.string().max(300).optional(),
        })
        .parse(req.body);
      const user = req.user!;

      const updated = await withTransaction(async (client) => {
        const { rows } = await client.query<{
          id: string;
          student_id: string;
          status: string;
        }>(`SELECT id, student_id, status FROM outpasses WHERE id = $1 FOR UPDATE`, [
          req.params.id,
        ]);
        const op = rows[0];
        if (!op) throw new AppError(404, "Outpass not found");
        if (op.status !== "PENDING_WARDEN") {
          throw new AppError(400, "Outpass is not pending warden review");
        }

        const nextStatus = decision === "APPROVE" ? "APPROVED" : "REJECTED";
        const qrToken = decision === "APPROVE" ? randomToken(24) : null;

        const resUp = await client.query(
          `UPDATE outpasses
           SET status = $1, approved_by_id = $2, warden_note = $3,
               qr_token_hash = $4, qr_token_enc = $5, updated_at = NOW()
           WHERE id = $6 RETURNING *`,
          [
            nextStatus,
            user.id,
            note ?? null,
            qrToken ? sha256(qrToken) : null,
            qrToken ? encryptText(qrToken) : null,
            op.id,
          ]
        );

        await client.query(
          `INSERT INTO status_events (entity_type, entity_id, from_status, to_status, actor_id, note)
           VALUES ('OUTPASS', $1, 'PENDING_WARDEN', $2, $3, $4)`,
          [op.id, nextStatus, user.id, note ?? null]
        );

        await createNotification(
          {
            userId: op.student_id,
            type: "OUTPASS",
            title: `Outpass ${nextStatus}`,
            body:
              decision === "APPROVE"
                ? "Your outpass has been approved. QR pass is ready."
                : `Your outpass was rejected.${note ? ` Note: ${note}` : ""}`,
            link: "/outpass",
          },
          client
        );

        return resUp.rows[0];
      });

      res.json({ outpass: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/scan",
  requireRole("SECURITY", "ADMIN"),
  async (req, res, next) => {
    try {
      const { qrToken } = z.object({ qrToken: z.string().min(10) }).parse(req.body);
      const tokenHash = sha256(qrToken);
      const user = req.user!;

      const updated = await withTransaction(async (client) => {
        const { rows } = await client.query<{
          id: string;
          student_id: string;
          hostel_id: string;
          status: string;
          expected_in_at: Date;
        }>(`SELECT * FROM outpasses WHERE qr_token_hash = $1 FOR UPDATE`, [
          tokenHash,
        ]);
        const op = rows[0];
        if (!op) throw new AppError(404, "Invalid QR pass");

        if (op.status === "APPROVED") {
          const resUp = await client.query(
            `UPDATE outpasses
             SET status = 'EXITED', exit_scanned_by_id = $1, actual_out_at = NOW(), updated_at = NOW()
             WHERE id = $2 RETURNING *`,
            [user.id, op.id]
          );
          await client.query(
            `INSERT INTO status_events (entity_type, entity_id, from_status, to_status, actor_id)
             VALUES ('OUTPASS', $1, 'APPROVED', 'EXITED', $2)`,
            [op.id, user.id]
          );
          return resUp.rows[0];
        }

        if (op.status === "EXITED") {
          const isLate = new Date() > new Date(op.expected_in_at);
          const resUp = await client.query(
            `UPDATE outpasses
             SET status = 'RETURNED', return_scanned_by_id = $1, actual_in_at = NOW(),
                 is_late = $2, late_notified_at = CASE WHEN $2 THEN NOW() ELSE NULL END,
                 updated_at = NOW()
             WHERE id = $3 RETURNING *`,
            [user.id, isLate, op.id]
          );
          await client.query(
            `INSERT INTO status_events (entity_type, entity_id, from_status, to_status, actor_id)
             VALUES ('OUTPASS', $1, 'EXITED', 'RETURNED', $2)`,
            [op.id, user.id]
          );
          if (isLate) {
            await notifyHostelStaff(
              op.hostel_id,
              ["WARDEN"],
              {
                type: "LATE_ENTRY",
                title: "Late Entry Alert",
                body: "A student returned past their expected outpass return time.",
                priority: "HIGH",
              },
              client
            );
          }
          return resUp.rows[0];
        }

        throw new AppError(400, `Outpass cannot be scanned in status ${op.status}`);
      });

      res.json({ outpass: updated });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/:id/safe-arrival", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const { rows } = await query(
      `UPDATE outpasses
       SET arrived_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND student_id = $2 AND status IN ('EXITED', 'RETURNED')
       RETURNING *`,
      [req.params.id, req.user!.id]
    );
    if (!rows[0]) throw new AppError(404, "Active outpass not found");
    res.json({ outpass: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;

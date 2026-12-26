import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../config/db";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { AppError } from "../middleware/errorHandler";

const router = Router();
router.use(requireAuth);

router.get("/facilities", async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT f.*, json_agg(fu.*) AS units
       FROM facilities f
       LEFT JOIN facility_units fu ON fu.facility_id = f.id AND fu.is_active = TRUE
       GROUP BY f.id
       ORDER BY f.name`
    );
    res.json({ facilities: rows });
  } catch (err) {
    next(err);
  }
});

router.get("/slots", async (req, res, next) => {
  try {
    const kind = req.query.kind as string | undefined;
    const date = req.query.date as string | undefined;
    const { rows } = await query(
      `SELECT * FROM resource_slots
       WHERE ($1::text IS NULL OR kind = $1)
         AND ($2::date IS NULL OR slot_date = $2::date)
       ORDER BY starts_at ASC`,
      [kind ?? null, date ?? null]
    );
    res.json({ slots: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/book", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const { slotId } = z.object({ slotId: z.string().uuid() }).parse(req.body);
    const user = req.user!;

    const booking = await withTransaction(async (client) => {
      const slotRes = await client.query<{ id: string }>(
        `UPDATE resource_slots
         SET booked_count = booked_count + 1
         WHERE id = $1 AND blocked = FALSE AND booked_count < capacity
         RETURNING id`,
        [slotId]
      );
      if (!slotRes.rows[0]) {
        throw new AppError(409, "Slot is full, blocked, or not found");
      }

      const bRes = await client.query(
        `INSERT INTO slot_bookings (slot_id, student_id, exclusive_key)
         VALUES ($1, $2, $3) RETURNING *`,
        [slotId, user.id, `SLOT:${user.id}:${slotId}`]
      );
      return bRes.rows[0];
    });

    res.status(201).json({ booking });
  } catch (err) {
    next(err);
  }
});

router.post("/bookings/:id/cancel", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const user = req.user!;
    const cancelled = await withTransaction(async (client) => {
      const bRes = await client.query<{ id: string; slot_id: string }>(
        `UPDATE slot_bookings
         SET status = 'CANCELLED', exclusive_key = NULL, updated_at = NOW()
         WHERE id = $1 AND student_id = $2 AND status = 'BOOKED'
         RETURNING id, slot_id`,
        [req.params.id, user.id]
      );
      if (!bRes.rows[0]) {
        throw new AppError(404, "Active booking not found");
      }
      await client.query(
        `UPDATE resource_slots SET booked_count = GREATEST(0, booked_count - 1) WHERE id = $1`,
        [bRes.rows[0].slot_id]
      );
      return bRes.rows[0];
    });
    res.json({ booking: cancelled });
  } catch (err) {
    next(err);
  }
});

export default router;

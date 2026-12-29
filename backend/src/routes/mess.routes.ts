import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../config/db";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { AppError } from "../middleware/errorHandler";

const router = Router();
router.use(requireAuth);

router.get("/menu", async (req, res, next) => {
  try {
    const messId = (req.query.messId as string) || req.user!.messId;
    if (!messId) throw new AppError(400, "messId is required");

    const { rows } = await query(
      `SELECT * FROM menu_items WHERE mess_id = $1 ORDER BY meal_date ASC, meal_type ASC`,
      [messId]
    );
    res.json({ menu: rows });
  } catch (err) {
    next(err);
  }
});

router.put(
  "/menu",
  requireRole("MESS_STAFF", "ADMIN"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          messId: z.string().uuid(),
          mealDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          mealType: z.enum(["BREAKFAST", "LUNCH", "SNACKS", "DINNER"]),
          items: z.string().min(2),
        })
        .parse(req.body);

      const { rows } = await query(
        `INSERT INTO menu_items (mess_id, meal_date, meal_type, items)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (mess_id, meal_date, meal_type)
         DO UPDATE SET items = EXCLUDED.items, updated_at = NOW()
         RETURNING *`,
        [data.messId, data.mealDate, data.mealType, data.items]
      );
      res.json({ item: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

// Preferred meal time slots (stored in resource_slots with kind = 'MEAL')
router.get("/slots", async (req, res, next) => {
  try {
    const date = req.query.date as string | undefined;
    const { rows } = await query(
      `SELECT * FROM resource_slots
       WHERE kind = 'MEAL' AND ($1::date IS NULL OR slot_date = $1::date)
       ORDER BY starts_at ASC`,
      [date ?? null]
    );
    res.json({ slots: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/slots/:slotId/book", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const user = req.user!;
    const booking = await withTransaction(async (client) => {
      const slotRes = await client.query(
        `UPDATE resource_slots
         SET booked_count = booked_count + 1
         WHERE id = $1 AND kind = 'MEAL' AND blocked = FALSE AND booked_count < capacity
         RETURNING *`,
        [req.params.slotId]
      );
      if (!slotRes.rows[0]) {
        throw new AppError(409, "Meal slot is full or unavailable");
      }
      const bRes = await client.query(
        `INSERT INTO slot_bookings (slot_id, student_id, exclusive_key)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [req.params.slotId, user.id, `MEAL:${user.id}:${req.params.slotId}`]
      );
      return bRes.rows[0];
    });
    res.status(201).json({ booking });
  } catch (err) {
    next(err);
  }
});

router.post("/skip", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const data = z
      .object({
        mealDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        mealType: z.enum(["BREAKFAST", "LUNCH", "SNACKS", "DINNER"]),
      })
      .parse(req.body);

    const { rows } = await query(
      `INSERT INTO meal_skips (student_id, meal_date, meal_type)
       VALUES ($1, $2, $3)
       ON CONFLICT (student_id, meal_date, meal_type) DO NOTHING
       RETURNING *`,
      [req.user!.id, data.mealDate, data.mealType]
    );
    res.status(201).json({ skip: rows[0] ?? null });
  } catch (err) {
    next(err);
  }
});

router.post("/pause", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const data = z
      .object({
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        reason: z.string().max(300).optional(),
      })
      .parse(req.body);

    const { rows } = await query(
      `INSERT INTO meal_pauses (student_id, start_date, end_date, reason)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.user!.id, data.startDate, data.endDate, data.reason ?? null]
    );
    res.status(201).json({ pause: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post("/feedback", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const user = req.user!;
    if (!user.messId) throw new AppError(400, "Student mess assignment missing");
    const data = z
      .object({
        mealDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        mealType: z.enum(["BREAKFAST", "LUNCH", "SNACKS", "DINNER"]),
        rating: z.number().int().min(1).max(5),
        suggestion: z.string().max(500).optional(),
      })
      .parse(req.body);

    const { rows } = await query(
      `INSERT INTO meal_feedback (student_id, mess_id, meal_date, meal_type, rating, suggestion)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (student_id, meal_date, meal_type)
       DO UPDATE SET rating = EXCLUDED.rating, suggestion = EXCLUDED.suggestion
       RETURNING *`,
      [
        user.id,
        user.messId,
        data.mealDate,
        data.mealType,
        data.rating,
        data.suggestion ?? null,
      ]
    );
    res.status(201).json({ feedback: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;

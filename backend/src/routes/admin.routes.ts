import { Router } from "express";
import { z } from "zod";
import { query } from "../config/db";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { AppError } from "../middleware/errorHandler";

const router = Router();
router.use(requireAuth);

// Reference lists (hostels & messes) for all authenticated users
router.get("/hostels", async (_req, res, next) => {
  try {
    const { rows } = await query("SELECT * FROM hostels ORDER BY name");
    res.json({ hostels: rows });
  } catch (err) {
    next(err);
  }
});

router.get("/messes", async (_req, res, next) => {
  try {
    const { rows } = await query("SELECT * FROM messes ORDER BY name");
    res.json({ messes: rows });
  } catch (err) {
    next(err);
  }
});

// Create resource slots (meal time slots, sports courts, laundry pickup/delivery)
router.post(
  "/slots",
  requireRole("ADMIN", "WARDEN", "MESS_STAFF", "LAUNDRY_STAFF"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          kind: z.enum([
            "SPORT",
            "MEAL",
            "LAUNDRY_PICKUP",
            "LAUNDRY_DELIVERY",
            "MESS_MONTHLY",
            "FACILITY",
          ]),
          resourceId: z.string().uuid(),
          label: z.string().max(100).optional(),
          slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          startsAt: z.string().datetime(),
          endsAt: z.string().datetime(),
          capacity: z.number().int().min(1),
        })
        .parse(req.body);

      const { rows } = await query(
        `INSERT INTO resource_slots
         (kind, resource_id, label, slot_date, starts_at, ends_at, capacity)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [
          data.kind,
          data.resourceId,
          data.label ?? null,
          data.slotDate,
          data.startsAt,
          data.endsAt,
          data.capacity,
        ]
      );
      res.status(201).json({ slot: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

// Block or unblock a slot
router.patch(
  "/slots/:id/block",
  requireRole("ADMIN", "WARDEN"),
  async (req, res, next) => {
    try {
      const { blocked, reason } = z
        .object({
          blocked: z.boolean(),
          reason: z.string().max(250).optional(),
        })
        .parse(req.body);

      const { rows } = await query(
        `UPDATE resource_slots SET blocked = $1, block_reason = $2 WHERE id = $3 RETURNING *`,
        [blocked, reason ?? null, req.params.id]
      );
      if (!rows[0]) throw new AppError(404, "Slot not found");
      res.json({ slot: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

// View audit logs (Admin / Warden)
router.get(
  "/audit-logs",
  requireRole("ADMIN", "WARDEN"),
  async (_req, res, next) => {
    try {
      const { rows } = await query(
        `SELECT al.*, u.name AS actor_name, u.role AS actor_role
         FROM audit_logs al
         JOIN users u ON u.id = al.actor_id
         ORDER BY al.created_at DESC
         LIMIT 100`
      );
      res.json({ logs: rows });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

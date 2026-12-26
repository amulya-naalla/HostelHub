import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../config/db";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { AppError } from "../middleware/errorHandler";
import { createNotification } from "../services/notification.service";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const user = req.user!;
    const { rows } = await query(
      `SELECT lo.*,
              (SELECT json_agg(li.*) FROM laundry_items li WHERE li.order_id = lo.id) AS items
       FROM laundry_orders lo
       WHERE ($1 = 'STUDENT' AND lo.student_id = $2)
          OR ($1 IN ('LAUNDRY_STAFF', 'ADMIN', 'WARDEN'))
       ORDER BY lo.created_at DESC`,
      [user.role, user.id]
    );
    res.json({ orders: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const user = req.user!;
    if (!user.hostelId) throw new AppError(400, "Student hostel missing");

    const data = z
      .object({
        pickupSlotId: z.string().uuid(),
        deliverySlotId: z.string().uuid(),
        location: z.string().min(2).max(120),
        instructions: z.string().max(300).optional(),
        services: z.array(z.string()).min(1),
        treatments: z.array(z.string()).default([]),
        items: z
          .array(
            z.object({
              garment: z.string().min(1).max(80),
              quantity: z.number().int().min(1),
            })
          )
          .min(1),
      })
      .parse(req.body);

    const orderCode = `LND-${Date.now().toString(36).toUpperCase()}`;

    const order = await withTransaction(async (client) => {
      const pSlot = await client.query(
        `UPDATE resource_slots SET booked_count = booked_count + 1
         WHERE id = $1 AND kind = 'LAUNDRY_PICKUP' AND blocked = FALSE AND booked_count < capacity
         RETURNING id`,
        [data.pickupSlotId]
      );
      if (!pSlot.rows[0]) throw new AppError(409, "Pickup slot unavailable");

      const dSlot = await client.query(
        `UPDATE resource_slots SET booked_count = booked_count + 1
         WHERE id = $1 AND kind = 'LAUNDRY_DELIVERY' AND blocked = FALSE AND booked_count < capacity
         RETURNING id`,
        [data.deliverySlotId]
      );
      if (!dSlot.rows[0]) throw new AppError(409, "Delivery slot unavailable");

      const oRes = await client.query(
        `INSERT INTO laundry_orders
         (order_code, student_id, hostel_id, pickup_slot_id, delivery_slot_id,
          location, instructions, services, treatments)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [
          orderCode,
          user.id,
          user.hostelId,
          data.pickupSlotId,
          data.deliverySlotId,
          data.location,
          data.instructions ?? null,
          JSON.stringify(data.services),
          JSON.stringify(data.treatments),
        ]
      );
      const orderId = oRes.rows[0].id;

      for (const item of data.items) {
        await client.query(
          `INSERT INTO laundry_items (order_id, garment, quantity) VALUES ($1, $2, $3)`,
          [orderId, item.garment, item.quantity]
        );
      }

      return oRes.rows[0];
    });

    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/:id/status",
  requireRole("LAUNDRY_STAFF", "ADMIN"),
  async (req, res, next) => {
    try {
      const { status } = z
        .object({
          status: z.enum([
            "PICKED_UP",
            "WASHING",
            "DRYING",
            "IRONING",
            "READY",
            "DELIVERED",
          ]),
        })
        .parse(req.body);

      const { rows } = await query<{ id: string; student_id: string }>(
        `UPDATE laundry_orders SET status = $1, updated_at = NOW()
         WHERE id = $2 RETURNING id, student_id`,
        [status, req.params.id]
      );
      if (!rows[0]) throw new AppError(404, "Laundry order not found");

      await createNotification({
        userId: rows[0].student_id,
        type: "LAUNDRY",
        title: `Laundry Status: ${status}`,
        body: `Your laundry order is now ${status.replace("_", " ").toLowerCase()}.`,
        link: "/laundry",
      });

      res.json({ order: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/:id/rating", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const data = z
      .object({
        rating: z.number().int().min(1).max(5),
        comment: z.string().max(300).optional(),
      })
      .parse(req.body);

    const { rows } = await query(
      `INSERT INTO laundry_ratings (order_id, student_id, rating, comment)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.params.id, req.user!.id, data.rating, data.comment ?? null]
    );
    res.status(201).json({ rating: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;

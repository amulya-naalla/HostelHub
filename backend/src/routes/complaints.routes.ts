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
      `SELECT c.*,
              (SELECT COUNT(*)::int FROM complaint_upvotes cu WHERE cu.complaint_id = c.id) AS upvote_count,
              EXISTS (
                SELECT 1 FROM complaint_upvotes cu WHERE cu.complaint_id = c.id AND cu.user_id = $1
              ) AS my_upvoted
       FROM complaints c
       WHERE (c.is_private = FALSE OR c.author_id = $1 OR $2 IN ('WARDEN', 'ADMIN', 'MAINTENANCE'))
         AND ($3::uuid IS NULL OR c.hostel_id = $3)
       ORDER BY c.created_at DESC`,
      [
        user.id,
        user.role,
        user.role === "ADMIN" ? null : user.hostelId,
      ]
    );
    res.json({ complaints: rows });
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
        category: z.string().min(2).max(50),
        title: z.string().min(3).max(200),
        description: z.string().min(5),
        isPrivate: z.boolean().optional(),
      })
      .parse(req.body);

    const assigneeRole =
      data.category.toUpperCase() === "MESS" ? "MESS_STAFF" : "MAINTENANCE";

    const complaint = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO complaints (author_id, hostel_id, category, title, description, assignee_role, is_private)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [
          user.id,
          user.hostelId,
          data.category,
          data.title,
          data.description,
          assigneeRole,
          Boolean(data.isPrivate),
        ]
      );
      await client.query(
        `INSERT INTO status_events (entity_type, entity_id, to_status, actor_id)
         VALUES ('COMPLAINT', $1, 'REPORTED', $2)`,
        [rows[0].id, user.id]
      );
      return rows[0];
    });

    res.status(201).json({ complaint });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/upvote", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const user = req.user!;
    const cRes = await query<{ author_id: string }>(
      "SELECT author_id FROM complaints WHERE id = $1",
      [req.params.id]
    );
    if (!cRes.rows[0]) throw new AppError(404, "Complaint not found");
    if (cRes.rows[0].author_id === user.id) {
      throw new AppError(400, "Cannot upvote your own complaint");
    }

    await query(
      `INSERT INTO complaint_upvotes (complaint_id, user_id)
       VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [req.params.id, user.id]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/:id/acknowledge",
  requireRole("WARDEN", "MAINTENANCE", "MESS_STAFF", "ADMIN"),
  async (req, res, next) => {
    try {
      const user = req.user!;
      const updated = await withTransaction(async (client) => {
        const { rows } = await client.query<{
          id: string;
          author_id: string;
          status: string;
        }>(
          `UPDATE complaints
           SET status = 'ACKNOWLEDGED', acknowledged_by_id = $1, acknowledged_at = NOW(), updated_at = NOW()
           WHERE id = $2 AND status = 'REPORTED'
           RETURNING *`,
          [user.id, req.params.id]
        );
        if (!rows[0]) {
          throw new AppError(404, "Complaint not found or already acknowledged");
        }
        await client.query(
          `INSERT INTO status_events (entity_type, entity_id, from_status, to_status, actor_id)
           VALUES ('COMPLAINT', $1, 'REPORTED', 'ACKNOWLEDGED', $2)`,
          [rows[0].id, user.id]
        );
        await createNotification(
          {
            userId: rows[0].author_id,
            type: "COMPLAINT",
            title: "Complaint Acknowledged",
            body: `Your complaint has been acknowledged by ${user.name}.`,
            link: "/complaints",
          },
          client
        );
        return rows[0];
      });
      res.json({ complaint: updated });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

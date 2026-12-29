import { Router } from "express";
import { z } from "zod";
import { query } from "../config/db";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { AppError } from "../middleware/errorHandler";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const user = req.user!;
    const { rows } = await query(
      `SELECT a.*, u.name AS author_name,
              EXISTS (
                SELECT 1 FROM announcement_reads ar
                WHERE ar.announcement_id = a.id AND ar.user_id = $1
              ) AS is_read
       FROM announcements a
       JOIN users u ON u.id = a.author_id
       WHERE a.scope = 'ALL'
          OR (a.scope = 'HOSTEL' AND a.hostel_id = $2)
          OR (a.scope = 'MESS' AND a.mess_id = $3)
          OR $4 = 'ADMIN'
       ORDER BY a.pinned DESC, a.created_at DESC`,
      [user.id, user.hostelId, user.messId, user.role]
    );
    res.json({ announcements: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  requireRole("WARDEN", "MESS_STAFF", "ADMIN"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          title: z.string().min(3).max(200),
          body: z.string().min(3),
          scope: z.enum(["ALL", "HOSTEL", "MESS"]),
          hostelId: z.string().uuid().optional(),
          messId: z.string().uuid().optional(),
          pinned: z.boolean().optional(),
        })
        .parse(req.body);

      const { rows } = await query(
        `INSERT INTO announcements (author_id, title, body, scope, hostel_id, mess_id, pinned)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [
          req.user!.id,
          data.title,
          data.body,
          data.scope,
          data.hostelId ?? null,
          data.messId ?? null,
          Boolean(data.pinned),
        ]
      );
      res.status(201).json({ announcement: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/:id/read", async (req, res, next) => {
  try {
    await query(
      `INSERT INTO announcement_reads (announcement_id, user_id)
       VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [req.params.id, req.user!.id]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete(
  "/:id",
  requireRole("WARDEN", "MESS_STAFF", "ADMIN"),
  async (req, res, next) => {
    try {
      const { rowCount } = await query(
        `DELETE FROM announcements WHERE id = $1 AND (author_id = $2 OR $3 = 'ADMIN')`,
        [req.params.id, req.user!.id, req.user!.role]
      );
      if (!rowCount) throw new AppError(404, "Announcement not found or forbidden");
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

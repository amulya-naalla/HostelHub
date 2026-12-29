import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../config/db";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { AppError } from "../middleware/errorHandler";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const user = req.user!;
    const topic = req.query.topic as string | undefined;
    const { rows } = await query(
      `SELECT fp.*, u.name AS author_name,
              (SELECT COUNT(*)::int FROM forum_comments fc WHERE fc.post_id = fp.id) AS comment_count
       FROM forum_posts fp
       JOIN users u ON u.id = fp.author_id
       WHERE fp.hidden_at IS NULL
         AND ($1::uuid IS NULL OR fp.hostel_id = $1)
         AND ($2::text IS NULL OR fp.topic = $2)
       ORDER BY fp.created_at DESC
       LIMIT 100`,
      [user.role === "ADMIN" ? null : user.hostelId, topic ?? null]
    );
    res.json({ posts: rows });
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
        topic: z.enum(["GENERAL", "CAB_SHARING", "DISCUSSION", "LOST_FOUND", "HELP"]),
        title: z.string().max(160).optional(),
        body: z.string().min(1).max(500),
        metadata: z.record(z.unknown()).optional(),
      })
      .parse(req.body);

    const { rows } = await query(
      `INSERT INTO forum_posts (hostel_id, author_id, topic, title, body, metadata)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [
        user.hostelId,
        user.id,
        data.topic,
        data.title ?? null,
        data.body,
        data.metadata ? JSON.stringify(data.metadata) : null,
      ]
    );
    res.status(201).json({ post: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get("/:postId/comments", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT fc.*, u.name AS author_name
       FROM forum_comments fc
       JOIN users u ON u.id = fc.author_id
       WHERE fc.post_id = $1
       ORDER BY fc.created_at ASC`,
      [req.params.postId]
    );
    res.json({ comments: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/:postId/comments", async (req, res, next) => {
  try {
    const { body } = z.object({ body: z.string().min(1).max(500) }).parse(req.body);
    const { rows } = await query(
      `INSERT INTO forum_comments (post_id, author_id, body)
       VALUES ($1, $2, $3) RETURNING *`,
      [req.params.postId, req.user!.id, body]
    );
    res.status(201).json({ comment: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post("/:postId/report", async (req, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().max(250).optional() }).parse(req.body);
    const result = await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO forum_reports (post_id, reporter_id, reason)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [req.params.postId, req.user!.id, reason ?? null]
      );
      const countRes = await client.query<{ count: string }>(
        `SELECT COUNT(*) FROM forum_reports WHERE post_id = $1`,
        [req.params.postId]
      );
      const reportCount = Number(countRes.rows[0].count);
      if (reportCount >= 3) {
        await client.query(
          `UPDATE forum_posts
           SET hidden_at = NOW(), hidden_reason = 'Auto-hidden after 3 reports'
           WHERE id = $1 AND hidden_at IS NULL`,
          [req.params.postId]
        );
      }
      return { reportCount };
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;

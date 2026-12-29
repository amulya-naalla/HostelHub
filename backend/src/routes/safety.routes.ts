import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../config/db";
import { requireAuth } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { AppError } from "../middleware/errorHandler";
import { encryptText, randomToken, sha256 } from "../utils/crypto";
import { notifyHostelStaff } from "../services/notification.service";

const router = Router();
router.use(requireAuth);

// --- 1. SOS BUTTON ---
router.post("/sos", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const user = req.user!;
    if (!user.hostelId) throw new AppError(400, "Student hostel missing");
    const data = z
      .object({
        locationText: z.string().max(250).optional(),
        latitude: z.number().optional(),
        longitude: z.number().optional(),
      })
      .parse(req.body);

    const alert = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO sos_alerts (student_id, hostel_id, location_text, latitude, longitude)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [
          user.id,
          user.hostelId,
          data.locationText ?? null,
          data.latitude ?? null,
          data.longitude ?? null,
        ]
      );
      await notifyHostelStaff(
        user.hostelId!,
        ["WARDEN", "SECURITY", "ADMIN"],
        {
          type: "SOS",
          title: "EMERGENCY SOS ALERT",
          body: `${user.name} triggered an SOS alert!`,
          link: "/staff/security",
          priority: "URGENT",
        },
        client
      );
      return rows[0];
    });

    res.status(201).json({ alert });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/sos/:id",
  requireRole("WARDEN", "SECURITY", "ADMIN"),
  async (req, res, next) => {
    try {
      const { action, resolutionNote } = z
        .object({
          action: z.enum(["ACKNOWLEDGE", "RESOLVE"]),
          resolutionNote: z.string().max(400).optional(),
        })
        .parse(req.body);

      const { rows } = await query(
        action === "ACKNOWLEDGE"
          ? `UPDATE sos_alerts
             SET status = 'ACKNOWLEDGED', acknowledged_by_id = $1, acknowledged_at = NOW(), updated_at = NOW()
             WHERE id = $2 AND status = 'ACTIVE' RETURNING *`
          : `UPDATE sos_alerts
             SET status = 'RESOLVED', resolved_by_id = $1, resolved_at = NOW(),
                 resolution_note = $3, updated_at = NOW()
             WHERE id = $2 AND status IN ('ACTIVE', 'ACKNOWLEDGED') RETURNING *`,
        action === "ACKNOWLEDGE"
          ? [req.user!.id, req.params.id]
          : [req.user!.id, req.params.id, resolutionNote ?? null]
      );
      if (!rows[0]) throw new AppError(404, "SOS alert not found or invalid state");
      res.json({ alert: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

// --- 2. NIGHT SECURITY REQUESTS ---
router.get("/night-requests", async (req, res, next) => {
  try {
    const user = req.user!;
    const { rows } = await query(
      `SELECT * FROM night_security_requests
       WHERE ($1 = 'STUDENT' AND student_id = $2)
          OR ($1 IN ('SECURITY', 'WARDEN', 'ADMIN'))
       ORDER BY created_at DESC`,
      [user.role, user.id]
    );
    res.json({ requests: rows });
  } catch (err) {
    next(err);
  }
});

router.post("/night-requests", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const user = req.user!;
    if (!user.hostelId) throw new AppError(400, "Student hostel missing");
    const data = z
      .object({
        requestType: z.string().min(2).max(50),
        location: z.string().min(2).max(200),
        requestedFor: z.string().datetime(),
        note: z.string().max(300).optional(),
      })
      .parse(req.body);

    const { rows } = await query(
      `INSERT INTO night_security_requests
       (student_id, hostel_id, request_type, location, requested_for, note)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [
        user.id,
        user.hostelId,
        data.requestType,
        data.location,
        data.requestedFor,
        data.note ?? null,
      ]
    );
    res.status(201).json({ request: rows[0] });
  } catch (err) {
    next(err);
  }
});

// --- 3. VISITOR APPROVAL ---
router.post("/visitors", requireRole("STUDENT", "SECURITY"), async (req, res, next) => {
  try {
    const user = req.user!;
    const data = z
      .object({
        studentId: z.string().uuid().optional(),
        hostelId: z.string().uuid().optional(),
        visitorName: z.string().min(2).max(120),
        visitorPhone: z.string().min(8).max(20),
        relation: z.string().min(2).max(60),
        purpose: z.string().min(2).max(300),
        expectedAt: z.string().datetime(),
        expectedOutAt: z.string().datetime().optional(),
      })
      .parse(req.body);

    const targetStudentId =
      user.role === "STUDENT" ? user.id : data.studentId!;
    const targetHostelId =
      user.role === "STUDENT" ? user.hostelId! : data.hostelId!;

    const { rows } = await query(
      `INSERT INTO visitors
       (student_id, hostel_id, visitor_name, visitor_phone, relation, purpose,
        expected_at, expected_out_at, initiated_by, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [
        targetStudentId,
        targetHostelId,
        data.visitorName,
        data.visitorPhone,
        data.relation,
        data.purpose,
        data.expectedAt,
        data.expectedOutAt ?? null,
        user.role === "SECURITY" ? "SECURITY" : "STUDENT",
        user.role === "SECURITY" ? "PENDING_STUDENT" : "PENDING_WARDEN",
      ]
    );
    res.status(201).json({ visitor: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/visitors/:id/approve",
  requireRole("WARDEN", "ADMIN"),
  async (req, res, next) => {
    try {
      const qrToken = randomToken(24);
      const { rows } = await query(
        `UPDATE visitors
         SET status = 'APPROVED', approved_by_id = $1,
             qr_token_hash = $2, qr_token_enc = $3, updated_at = NOW()
         WHERE id = $4 AND status = 'PENDING_WARDEN'
         RETURNING *`,
        [req.user!.id, sha256(qrToken), encryptText(qrToken), req.params.id]
      );
      if (!rows[0]) throw new AppError(404, "Visitor request not found");
      res.json({ visitor: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

// --- 4. EMERGENCY BROADCASTS ---
router.get("/broadcasts", async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT eb.*,
              EXISTS (
                SELECT 1 FROM broadcast_acknowledgements ba
                WHERE ba.broadcast_id = eb.id AND ba.user_id = $1
              ) AS acked
       FROM emergency_broadcasts eb
       WHERE eb.is_active = TRUE
       ORDER BY eb.created_at DESC`,
      [req.user!.id]
    );
    res.json({ broadcasts: rows });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/broadcasts",
  requireRole("WARDEN", "ADMIN"),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          title: z.string().min(3).max(200),
          message: z.string().min(3),
          severity: z.enum(["INFO", "WARNING", "EMERGENCY"]).default("EMERGENCY"),
        })
        .parse(req.body);

      const { rows } = await query(
        `INSERT INTO emergency_broadcasts (author_id, title, message, severity)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [req.user!.id, data.title, data.message, data.severity]
      );
      res.status(201).json({ broadcast: rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/broadcasts/:id/ack", async (req, res, next) => {
  try {
    await query(
      `INSERT INTO broadcast_acknowledgements (broadcast_id, user_id)
       VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [req.params.id, req.user!.id]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- 5. INCIDENT REPORTING ---
router.post("/incidents", async (req, res, next) => {
  try {
    const data = z
      .object({
        title: z.string().min(3).max(200),
        description: z.string().min(5),
        location: z.string().min(2).max(200),
      })
      .parse(req.body);

    const { rows } = await query(
      `INSERT INTO incidents (reporter_id, hostel_id, title, description, location)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.user!.id, req.user!.hostelId, data.title, data.description, data.location]
    );
    res.status(201).json({ incident: rows[0] });
  } catch (err) {
    next(err);
  }
});

// --- 6. EMERGENCY CONTACTS & TRUSTED CONTACTS ---
router.get("/emergency-contacts", async (req, res, next) => {
  try {
    const helplines = await query(
      `SELECT * FROM emergency_contacts
       WHERE is_active = TRUE AND (hostel_id IS NULL OR hostel_id = $1)
       ORDER BY category`,
      [req.user!.hostelId]
    );
    const trusted = await query(
      `SELECT * FROM trusted_contacts WHERE student_id = $1 ORDER BY created_at`,
      [req.user!.id]
    );
    res.json({ helplines: helplines.rows, trustedContacts: trusted.rows });
  } catch (err) {
    next(err);
  }
});

router.post("/trusted-contacts", requireRole("STUDENT"), async (req, res, next) => {
  try {
    const countRes = await query<{ count: string }>(
      `SELECT COUNT(*) FROM trusted_contacts WHERE student_id = $1`,
      [req.user!.id]
    );
    if (Number(countRes.rows[0].count) >= 3) {
      throw new AppError(400, "Maximum 3 trusted contacts allowed");
    }
    const data = z
      .object({
        name: z.string().min(2).max(120),
        phone: z.string().min(8).max(20),
        relation: z.string().min(2).max(60),
      })
      .parse(req.body);

    const { rows } = await query(
      `INSERT INTO trusted_contacts (student_id, name, phone, relation)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.user!.id, data.name, data.phone, data.relation]
    );
    res.status(201).json({ contact: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;

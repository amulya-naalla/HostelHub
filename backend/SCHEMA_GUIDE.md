# HostelHub PostgreSQL Schema Guide

Verified against PostgreSQL 17 (both local `hostelhub` and Supabase `HostelHub` / `msozkgsvppfkcjqigsqd`, `public` schema):

- **37** tables (**37 / 37** with RLS enabled on Supabase, `anon` / `authenticated` revoked)
- **70** foreign key constraints (all covered by B-tree indexes)
- **17** unique constraints
- **29** explicit `CHECK` constraints
- **119** indexes (including 45 covering FK indexes in `003_supabase_rls_and_indexes.sql`)

---

## Why This Schema Is Normalized (3NF)

1. **Separated Identity vs Role Data:**
   - `users` stores only core authentication and contact identity (`id`, `role`, `name`, `email`, `password_hash`, `phone`, `photo_url`, `is_active`).
   - `student_profiles` (1:1 with `users`) holds student-only fields (`hostel_id`, `mess_id`, `roll_no`, `room_no`, `parent_mobile`, `muted_until`, `sports_blocked_until`) — avoiding sparse `NULL` columns on staff accounts.
   - `staff_assignments` links wardens, security, mess, laundry, and maintenance staff to hostels/messes/categories without duplicating user info.
2. **Unified Slot & Booking Engine:**
   - `resource_slots` serves **sports**, **preferred meal time slots**, **laundry pickup/delivery**, **monthly mess**, and **study rooms** via `kind`.
   - Atomic SQL updates (`UPDATE resource_slots SET booked_count = booked_count + 1 WHERE ... AND booked_count < capacity`) prevent overbooking under concurrent requests.
3. **Proper Join Tables for M:N Relationships:**
   - `announcement_reads` (`announcements` ↔ `users`)
   - `complaint_upvotes` (`complaints` ↔ `users`)
   - `broadcast_acknowledgements` (`emergency_broadcasts` ↔ `users`)
   - `forum_reports` (`forum_posts` ↔ `users`)
4. **Centralized Audit & Workflow History:**
   - `status_events` records every state transition (`OUTPASS`, `COMPLAINT`, etc.).
   - `audit_logs` stores privileged actions with `JSONB` details.
   - `notifications` connects every module's alerts back to `users`.

---

## Security Design

- **Passwords:** Hashed with `bcryptjs` (never stored or returned in plaintext).
- **Sessions:** Random 32-byte token stored in an `HttpOnly`, `SameSite=Lax` cookie (`hh_session`); only its **SHA-256 hash** is stored in `sessions.token_hash`.
- **Outpass OTP:** 6-digit OTP stored as SHA-256 hash with 10-minute expiry and automatic lockout after 5 failed attempts (`otp_locked`).
- **QR Passes (Outpass & Visitors):** Random tokens encrypted at rest (`AES-256-GCM`) in `qr_token_enc` for display and indexed by SHA-256 hash in `qr_token_hash` for gate scanning.
- **Role-Based Access Control (RBAC):** Enforced server-side via `requireAuth` + `requireRole(...)` on every endpoint.
- **Hostel Scoping:** Students only see their own records or hostel-scoped public items; private complaints are restricted to author, warden, maintenance, and admin.

---

## Viewing the ER Diagram & Tables in pgAdmin 4

1. Open **pgAdmin 4** → expand **Servers → PostgreSQL 17** (password: `postgres`).
2. Navigate to **Databases → `hostelhub` → Schemas → `public` → Tables**.
3. Right-click **`hostelhub`** → **Generate ERD** to visually inspect all 37 tables and 70 foreign key lines!

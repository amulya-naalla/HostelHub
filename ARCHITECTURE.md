# Architecture

This document explains HostelHub in plain English so every team member can understand and present the code.

## Phase 0 — Foundation & Shared Engines

- **Database schema (`prisma/schema.prisma`)**: Covers users, roles, sessions, hostels, messes, complaints, upvotes, outpasses, menus, meal skips/pauses/feedback, sports facilities/units/slots/bookings/no-shows, laundry orders/items/ratings, announcements, forum messages/reports, SOS alerts, night requests, visitors, incidents, trusted contacts, broadcasts, notifications, push subscriptions, audit logs, settings, and simulated SMS outbox.
- **Auth & Roles (`src/lib/auth.ts`)**: Database-backed random session tokens hashed with SHA-256 and stored in an `HttpOnly`, `SameSite=Lax` cookie. Every API handler enforces roles on the server via `requireApiUser` / `requireApiRole`.
- **Time Handling (`src/lib/time.ts`)**: All timestamps stored in UTC; all display formatting, "today", and mess cutoffs computed in `Asia/Kolkata` (IST).
- **Shared Engines (`src/lib/engines/`)**:
  - `transition.ts`: State machine for `complaint`, `outpass`, `laundry`, `visitor`, `sos`, `nightRequest`, and `incident`. Verifies role permissions, uses compare-and-swap conditional updates to block races, writes `StatusEvent`, logs admin overrides in `AuditLog`, and triggers `notify`.
  - `reserve.ts`: Atomic reservation engine for sports, meal slots, laundry slots, and monthly mess selection. Runs `UPDATE Slot SET bookedCount = bookedCount + 1 WHERE id = ? AND blocked = 0 AND bookedCount < capacity` plus unique nullable `exclusiveKey` insert inside a transaction.
  - `notify.ts`: Saves in-app `Notification` rows and attempts Web Push delivery without ever failing the caller.
- **Scheduled Rules (`src/lib/rules.ts` & `/api/cron/tick`)**: Idempotent sweep run both on record reads and by cron every 5 minutes.

## Phase 1 — Complaints & Outpass

- **Complaints (`src/app/api/complaints/**`, `src/app/(app)/complaints/**`)**: Category-to-role routing, daily limit (5/student), keyword-based similar-issue detection before submit, anonymous upvotes (returns only count and `myUpvoted`, blocks self-upvote), private visibility enforcement (including image authorization via `/api/uploads/[name]`), client-side canvas metadata stripping (`src/lib/client-image.ts`), duplicate marking, 24h warden / 72h admin escalation, and 3-day auto-close.
- **Outpass (`src/app/api/outpass/**`, `src/app/(app)/outpass/**`)**: Parent 6-digit OTP sent via `SmsProvider` (shown at `/demo/sms` in demo mode), SHA-256 hashed OTP, 10-min expiry, 5-attempt atomic lockout, 60s resend cooldown (max 3), single active outpass rule, warden approval generating random QR token (encrypted at rest for owner display, hashed for gate scan), security camera/manual QR scan (`src/components/qr-scanner.tsx`) enforcing single-use exit & return windows, late entry flagging, safe arrival confirmation, and one-tap trip meal pause.

## Phase 2 — Mess & Sports

- **Mess (`src/app/api/mess/**`, `src/app/(app)/mess/**`, `src/app/(app)/staff/mess/**`)**: Daily menu, meal slot booking or skip, "copy to week", meal pause date range, server-enforced 9 PM IST previous-day cutoff, post-meal 1–5 star feedback, staff headcount dashboard (`total − paused − skipped`, showing slotted vs "no slot chosen"), and monthly mess selection via `reserve()`.
- **Sports (`src/app/api/sports/**`, `src/app/(app)/sports/**`)**: 1-hour slots across 7 seeded facilities (4 squash courts + placeholders), 3-day booking window, max 2 upcoming bookings, 1h cancellation cutoff, venue check-in code within 15 min, automatic no-show recording, 3 no-shows/30d block (liftable by Admin), and slot blocking with student notifications.

## Phase 3 — SOS, Broadcasts & Announcements

- **SOS (`src/app/api/sos/**`, `src/components/sos-button.tsx`)**: Press-and-hold 2s trigger with optional GPS, always shows emergency tap-to-call button and disclaimer. Trusted contacts are returned strictly to wardens/security/admin while an SOS is active/acknowledged. Escalates after 2 min if unacknowledged.
- **Broadcasts (`src/app/api/broadcasts/**`, `src/components/broadcast-banner.tsx`)**: Warden/Admin confirm-step emergency broadcast displayed as a full-width top banner with "I'm safe" tracking and non-responder list.
- **Announcements (`src/app/api/announcements/**`, `src/app/(app)/announcements/**`)**: Scoped to `ALL`, `HOSTEL`, or `MESS`, with pinning, unread indicators, and read counts for staff.
- **Student Home (`src/app/(app)/dashboard/page.tsx`)**: Shows SOS button, active outpass/QR link, quick links, today's menu, and unread announcements.

## Phase 4 — Laundry, Safety Modules, Forum & Admin Console

- **Laundry (`src/app/api/laundry/**`, `src/app/(app)/laundry/**`, `src/app/(app)/staff/laundry/**`)**: Services/treatments selection, dynamic stage pipeline skipping unneeded steps, pickup & delivery slot reservation via `reserve()`, pickup count mismatch confirmation, delay flag, delivery confirmation, printable receipt (no amounts), and post-delivery rating.
- **Safety Modules (`src/app/api/safety/**`, `src/app/(app)/safety/**`)**: Trusted contacts (max 3), night security requests, visitor approval with QR passes (including security-logged unannounced visitor flow), and restricted incident reports.
- **Hostel Forum (`src/app/api/forum/**`, `src/app/(app)/forum/**`)**: Per-hostel chat with topics, 500-char limit, 5 msgs/30s rate limit, auto-hide after 3 distinct reports, and audited warden hide/unhide/mute actions.
- **Staff Work Queues (`src/app/(app)/staff/**`)**: Dedicated landing views for Warden, Security (+ Gate QR Scanner), Mess Staff, Laundry Staff, Maintenance, and Admin (CSV roster import, mess/sports capacities, slot block/unblock, lift no-show blocks, emergency numbers & settings, audit log viewer, demo reset).

## Phase 5 — Verification & Hardening

- Vitest suite (`tests/engines.test.ts`, `tests/workflows.test.ts`) validates parallel race safety, state machine role checks, IST cutoff, double upvote prevention, QR reuse rejection, and OTP lockout.
- Hostile-user review hardened hostel scoping on SOS & visitors, category-role scoping on complaints, atomic OTP attempt increments, and author/hostel checks on announcement pin/delete.

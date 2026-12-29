# HostelHub — One App for Hostel Life at IIT Hyderabad

HostelHub replaces scattered campus group chats, Google Forms, and separate email threads with a single mobile-first web app (installable as a PWA) covering **complaints, outpass with parent OTP & QR gate scan, mess management, sports booking, laundry, announcements, hostel forum, and campus safety**.

> **Zero payments, prices, wallets, or fees.** All seeded personal data, phone numbers, hostel-cluster mappings, and capacities (except Squash: 4 courts) are fictional placeholders editable by Admin.

## Quick Start (Local with Docker PostgreSQL)

```bash
npm install
cp .env.example .env
docker compose up -d
npm run db:push
npm run db:seed
npm run dev
```

Open http://localhost:3000.

*(Alternatively, point `DATABASE_URL` in `.env` directly to any plain PostgreSQL 14+ instance such as a local install or Neon.)*

## Demo Accounts (`DEMO_MODE=true`)

Password for every seeded account: `Password@123`

| Role | Email | Lands on |
|---|---|---|
| Student (Kalam) | `student@iith.local` | `/dashboard` |
| Warden (Kalam) | `warden@iith.local` | `/staff/warden` |
| Security Gate | `security@iith.local` | `/staff/security` |
| Mess Manager | `mess@iith.local` | `/staff/mess` |
| Laundry Staff | `laundry@iith.local` | `/staff/laundry` |
| Maintenance | `maintenance@iith.local` | `/staff/maintenance` |
| Admin (HCU) | `admin@iith.local` | `/staff/admin` |

Simulated parent OTP SMS messages appear at **`/demo/sms`**.

## Stack

- **Framework:** Next.js 15 (App Router) + TypeScript
- **Styling:** Tailwind CSS + shadcn-style UI components (`class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`)
- **Database:** Plain PostgreSQL via Prisma ORM (`docker-compose.yml` for local dev; Neon or any managed/self-hosted Postgres for deployment — no BaaS)
- **File Storage:** Local `./uploads` for dev/VPS, or S3-compatible object storage (Cloudflare R2, AWS S3, MinIO) via `S3_*` env vars on serverless hosts like Vercel
- **Auth:** Database-backed opaque sessions (`HttpOnly`, `SameSite=Lax` cookie) + `bcryptjs` hashed passwords + server-side role helper (`src/lib/auth.ts`)
- **Validation:** Zod
- **QR & Push:** `qrcode` (generator), `jsqr` (camera scanner with manual fallback), `web-push`
- **Testing:** Vitest

## Running Tests & Checks

```bash
npm run typecheck
npm test
npm run build
```

Test coverage includes:
- 20 parallel requests racing for the last mess slot (exactly 1 succeeds)
- Atomic booking release (`exclusiveKey` cleared) & switch
- Role & transition enforcement + required notes + admin override `AuditLog`
- IST 9 PM previous-day mess cutoff
- Double upvote prevention
- Outpass QR exit/return single-use enforcement & blocking student self-approval
- OTP expiry & 5-attempt lockout

## Deploying to Vercel + Neon PostgreSQL

1. Create a plain PostgreSQL database on **Neon** (free tier, no credit card) and copy the pooled `DATABASE_URL` (with `?sslmode=require`).
2. Configure environment variables in Vercel from `.env.example`:
   - `DATABASE_URL` (Neon pooled connection string)
   - `CRON_SECRET`, `QR_ENCRYPTION_SECRET`, `DEMO_MODE`, `COOKIE_SECURE=true`, `NEXT_PUBLIC_APP_URL`
   - Optional `VAPID_*` keys for Web Push
   - For persistent complaint photo uploads on Vercel's ephemeral filesystem, set `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `S3_REGION` (Cloudflare R2, AWS S3, or MinIO).
3. Push the schema and seed once against Neon:
   ```bash
   DATABASE_URL="<neon-url>" npx prisma db push
   DATABASE_URL="<neon-url>" npm run db:seed
   ```
4. Deploy on Vercel (`vercel.json` runs `/api/cron/tick` daily at `00:00 UTC` to fit the Vercel Hobby tier).
5. For 5-minute scheduled checks, point an external scheduler (e.g., cron-job.org or GitHub Actions) to `POST https://<your-app>/api/cron/tick` with `Authorization: Bearer <CRON_SECRET>`.

## Known Limits

- Simulated SMS via `SmsOutbox` at `/demo/sms` (no live telecom gateway)
- Placeholder capacities & hostel-cluster mappings (except Squash = 4 courts)
- Web Push delivery depends on browser/OS permissions (on iOS, install to Home Screen first)
- No offline QR scanning
- No real integration with IIT Hyderabad institute authentication or ERP systems

## Demo Video Order

1. Complaint submission, similar-issue match & anonymous upvote → staff resolves
2. Outpass request → parent OTP in `/demo/sms` → warden approves → gate QR scan (exit & return)
3. Meal skip/slot & mess staff headcount dashboard
4. Parallel race for a single mess/court slot (verified by Vitest)
5. Press-and-hold SOS alert & emergency broadcast banner
6. Quick tour of Laundry, Sports, Forum, Safety Center, and Admin Console

## Credits

- **Libraries:** Next.js, React, Prisma, Tailwind CSS, Lucide Icons, Zod, bcryptjs, qrcode, jsQR, web-push, Vitest, tsx.
- **AI Tools Used:** Antigravity (Gemini) for architecture, full-stack implementation, security review, and tests.

# HostelHub: one app for hostel life

HostelHub replaces WhatsApp groups, Google Forms and email threads for hostel and mess issues. Every request has an owner, a status and a history.

- **Live app:** https://hostelhub01.vercel.app/
- **Demo video:** [Watch on Google Drive](https://drive.google.com/file/d/1qDd62Hj6sZGmBLF0o__SIpc1GiAJOxab/view?usp=drive_link)
- **Repository:** https://github.com/amulya-naalla/HostelHub
- **Focus area:** Hostel and mess issues

## Screenshots

### Student dashboard
<img width="895" height="755" alt="Screenshot 2027-01-01 192304" src="https://github.com/user-attachments/assets/b2b82c6e-db27-4b22-92a9-6381882fc79d" />

### Complaint management
<img width="866" height="798" alt="Screenshot 2027-01-01 192514" src="https://github.com/user-attachments/assets/aaa8ad4b-a066-4733-ab06-5cfca943c613" />

### Mess management
<img width="855" height="577" alt="Screenshot 2027-01-01 192704" src="https://github.com/user-attachments/assets/1f8c07e7-3acb-4b98-8ae6-ce0418a96d92" />

### Admin console
<img width="852" height="747" alt="Screenshot 2027-01-01 192819" src="https://github.com/user-attachments/assets/d23a6f78-3023-454f-924c-bcf7b55a11f7" />

## Demo accounts

> These credentials are provided exclusively for demonstration purposes. All accounts use fictional data and should not be used for real-world authentication.

Open the [login page](https://hostelhub01.vercel.app/login) and pick a role under **Try a demo account**: Student, Warden, Security, Mess manager, Laundry, Maintenance or Admin. The password for all demo accounts is `Password@123`.

With `DEMO_MODE=true`, `/demo/sms` shows parent OTPs and password reset codes, and `/demo/venue-codes` shows sports check-in codes.

## User roles

| Role | Responsibilities |
|---|---|
| Student | Raise and upvote complaints, manage meals, book sports slots, order laundry, request outpasses and visitor passes, send SOS |
| Warden | Approve outpasses and visitor passes, handle hostel complaints and SOS alerts, post notices, send broadcasts, moderate the forum |
| Security | Scan outpasses, manage visitor check-in and check-out, respond to SOS, incidents and night requests |
| Mess manager | Publish menus, view headcounts and feedback, handle food complaints |
| Laundry | Confirm item counts, update order stages, flag delays |
| Maintenance | Handle civil, electrical, room and internet complaints |
| Admin | Manage users and roster import, capacities, slot blocks, no-show blocks, settings and audit logs |

## Features

### Complaints
- Similar open issues appear while a student types, so they can upvote instead of filing a duplicate.
- Upvotes are anonymous. Private complaints hide the author's identity from others.
- A complaint not acknowledged in 24 hours goes to the warden. One unresolved after 72 hours goes to the admin.
- The student confirms the fix or reopens it with a reason.

### Mess
- Students pick meal time slots with limited seats, and choose their mess each month.
- Meals can be skipped or changed until 9 PM IST the previous day, or paused for a trip.
- Staff see expected headcounts, ratings and suggestions.

### Outpass
- A parent confirms with an OTP before the warden can approve.
- The QR pass works once for exit and once for return, and late returns are flagged.

### Sports booking
- Students book courts and the gym up to three days ahead. Capacity is enforced in the database.
- A venue code confirms attendance. Three no-shows in 30 days block booking, for 7 days by default.

### More
- Laundry slots and stage tracking.
- SOS alerts, emergency broadcasts, visitor passes, night security requests and incident reports.
- Announcements, a moderated hostel forum, password reset and an installable PWA.

## Tech stack

- Next.js 15 (App Router), React 19, TypeScript
- Tailwind CSS
- Next.js API routes with Zod validation
- PostgreSQL with Prisma (Docker locally, Neon when deployed)
- Database-backed sessions in `HttpOnly` cookies, bcrypt password hashes, server-side role checks
- Local or S3-compatible file storage, Web Push, Vitest

> **Note:** The deployed application uses Next.js API routes. The `backend/` directory contains a standalone Express reference implementation and is not part of the active application.

## Architecture

<img width="571" height="573" alt="image" src="https://github.com/user-attachments/assets/5d7faa71-3857-4849-822d-11fd6ed6d704" />

Timed rules (escalations, expiry and no-shows) run from the cron endpoint and also when related pages are opened.

## Project structure

```text
HostelHub/
├── src/
│   ├── app/
│   │   ├── (app)/        Signed-in pages, including staff/
│   │   ├── api/          Backend API routes
│   │   ├── demo/         Demo helper pages
│   │   ├── login/
│   │   └── forgot-password/
│   ├── components/       UI and landing page components
│   └── lib/              Auth, rules, storage and engines/
├── prisma/               Database schema and seed
├── public/               Icons and landing images
├── tests/                Vitest tests
├── backend/              Unused Express reference
├── docker-compose.yml    Local PostgreSQL
└── package.json
```

## Run locally

Needs Node.js and Docker.

```bash
npm install
cp .env.example .env
docker compose up -d
npm run db:push
npm run db:seed
npm run dev
```

Open http://localhost:3000. If port 5432 is busy, set `POSTGRES_PORT=5433` and update `DATABASE_URL`.

Checks: `npm run typecheck`, `npm test`, `npm run build`. Use a local or disposable database for tests, never the live one.

## Environment variables

| Variable | Purpose | Value |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | Required |
| `CRON_SECRET` | Protects `/api/cron/tick` | Required, long random string |
| `QR_ENCRYPTION_SECRET` | Encrypts QR tokens | Required in production, long random string |
| `DEMO_MODE` | Enables demo logins, demo pages and data reset | `true` for the demo, otherwise `false` |
| `COOKIE_SECURE` | Sends the session cookie over HTTPS only | `true` deployed, `false` locally |
| `NEXT_PUBLIC_APP_URL` | Application URL, not currently read by the code | Optional |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push | Optional |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION` | Photo storage | Needed for uploads on Vercel |

## Deployment (Vercel and Neon)

1. Create a PostgreSQL database on Neon and copy the pooled connection string.
2. Create the tables and demo data from your computer, with `DATABASE_URL` in `.env` set to the Neon string:
   ```bash
   npm run db:push
   npm run db:seed
   ```
   If `db:push` hangs, use Neon's direct (non-pooled) string for this step. Then restore your local value.
3. In Vercel, import the GitHub repository with the Next.js preset.
4. Add the environment variables listed above.
5. For photo uploads, create an S3-compatible bucket (such as Cloudflare R2) and add the `S3_*` variables. Without it, uploads return `503` on Vercel.
6. Deploy, then sign in, book a slot, raise a complaint and open an outpass to verify.

**Database workflow:** the project uses `prisma db push`, not Prisma migrations. This suits a demo. Move to migrations before storing real data, and never run `npm run db:reset` on a live database, as it erases everything.

**Scheduled checks:** `vercel.json` runs the cron job once a day. For tighter timing, call `POST /api/cron/tick` every 5 minutes with `Authorization: Bearer <CRON_SECRET>`.

## Known limits

- SMS is simulated.
- No integration with institute login or ERP systems.
- All seeded people, phone numbers and capacities are fictional.
- QR scanning needs a network connection.
- Push notifications depend on browser permission. On iOS, install the app first.

## Credits

Next.js, React, Prisma, Tailwind CSS, Lucide, Zod, bcryptjs, qrcode, jsQR, web-push, Vitest and tsx.

**AI coding tools used:** Antigravity (Gemini) for architecture, implementation, security review and tests.

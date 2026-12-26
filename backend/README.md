# HostelHub Backend (Node.js + Express.js + PostgreSQL `pg`)

## Setup Steps

### Option A: Shared Cloud Database (Supabase — Already Deployed)

Project: **HostelHub** (`msozkgsvppfkcjqigsqd`, PostgreSQL 17.12, RLS locked down on all 37 tables, all 70 foreign keys indexed).

1. Copy `.env.example` → `.env` inside `backend/`.
2. In **Supabase Dashboard → Connect**, copy the **Session Pooler** URI and set `DATABASE_URL` in `backend\.env` (SSL is enabled automatically for non-localhost URLs).
3. Install dependencies and start the server:
   ```powershell
   cd backend
   npm install
   npm run dev
   ```
4. *(Optional)* In Supabase **Organization → Team → Invite**, add teammates who need dashboard access.

### Option B: Local PostgreSQL & pgAdmin 4

1. **Install PostgreSQL & pgAdmin 4** (free, open-source).
2. In **pgAdmin 4**, create a database named `hostelhub`.
3. Configure environment variables:
   ```powershell
   cd backend
   copy .env.example .env
   # Update DATABASE_URL with your PostgreSQL username/password
   ```
4. Install dependencies and initialize the database:
   ```powershell
   npm install
   npm run db:init
   npm run typecheck
   npm run dev
   ```
5. Verify the server at `http://localhost:4000/api/health`.

## Default Demo Accounts (Password: `Demo@1234`)

- **Student:** `student@hostelhub.local`
- **Warden:** `warden@hostelhub.local`
- **Security:** `security@hostelhub.local`
- **Mess Staff:** `mess@hostelhub.local`
- **Laundry Staff:** `laundry@hostelhub.local`
- **Maintenance:** `maintenance@hostelhub.local`
- **Admin:** `admin@hostelhub.local`

## API Modules

| Prefix | Module |
| --- | --- |
| `/api/auth` | Login, logout, session check (`/me`), student registration |
| `/api/outpass` | Outpass requests, parent OTP verification, warden approval, gate QR scan, safe arrival |
| `/api/mess` | Daily menu, preferred meal time slots, skips, pauses, feedback |
| `/api/announcements` | Campus/hostel/mess announcements and read tracking |
| `/api/complaints` | Complaints, upvotes, staff acknowledgements |
| `/api/resources` | Shared facilities, atomic slot booking & cancellation |
| `/api/forum` | Cab sharing, discussions, lost & found, comments, auto-hide reports |
| `/api/laundry` | Laundry orders, garment items, status updates, ratings |
| `/api/safety` | SOS alerts, night security requests, visitors, emergency broadcasts, incidents, contacts |
| `/api/notifications` | In-app notifications and read status |
| `/api/admin` | Hostels, messes, slot management, audit logs |

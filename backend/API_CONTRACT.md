# HostelHub Backend API Contract

Base URL: `http://localhost:4000`
Authentication: `HttpOnly` cookie `hh_session` (pass `credentials: "include"` in `fetch` calls from the frontend).

---

## Health
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ status: "ok", database: "postgresql" }` |

## Auth (`/api/auth`)
| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public | `{ email, password }` → sets `hh_session`, returns `{ user }` |
| `POST` | `/api/auth/logout` | Any | Deletes session & clears cookie |
| `GET` | `/api/auth/me` | Authenticated | Returns current user + student/staff hostel & mess profile |
| `POST` | `/api/auth/register-student` | `ADMIN`, `WARDEN` | Creates `users` + `student_profiles` in one transaction |

## Outpass Management (`/api/outpass`)
| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/outpass` | Authenticated | Students see own; Wardens see hostel; Security/Admin see all |
| `POST` | `/api/outpass` | `STUDENT` | Create outpass (checks single active outpass, generates 6-digit OTP) |
| `POST` | `/api/outpass/:id/verify-otp` | `STUDENT` | `{ otp }` → verifies parent OTP (max 5 attempts, 10m expiry) |
| `POST` | `/api/outpass/:id/decision` | `WARDEN`, `ADMIN` | `{ decision: "APPROVE" \| "REJECT", note? }` → generates QR pass |
| `POST` | `/api/outpass/scan` | `SECURITY`, `ADMIN` | `{ qrToken }` → marks `EXITED` then `RETURNED` (flags late entry!) |
| `POST` | `/api/outpass/:id/safe-arrival` | `STUDENT` | Records `arrived_at` timestamp |

## Food Preferences & Mess (`/api/mess`)
| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/mess/menu?messId=...` | Authenticated | Daily menu items |
| `PUT` | `/api/mess/menu` | `MESS_STAFF`, `ADMIN` | Upsert menu for date + meal type |
| `GET` | `/api/mess/slots?date=YYYY-MM-DD` | Authenticated | Available preferred meal time slots |
| `POST` | `/api/mess/slots/:slotId/book` | `STUDENT` | Atomic meal time slot booking |
| `POST` | `/api/mess/skip` | `STUDENT` | Skip a meal (`mealDate`, `mealType`) |
| `POST` | `/api/mess/pause` | `STUDENT` | Pause meals for a date range |
| `POST` | `/api/mess/feedback` | `STUDENT` | Submit 1–5 star meal rating |

## Announcements (`/api/announcements`)
| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/announcements` | Authenticated | Scoped announcements (`ALL`, `HOSTEL`, `MESS`) with `is_read` |
| `POST` | `/api/announcements` | `WARDEN`, `MESS_STAFF`, `ADMIN` | Publish announcement |
| `POST` | `/api/announcements/:id/read` | Authenticated | Mark announcement read |
| `DELETE` | `/api/announcements/:id` | `WARDEN`, `MESS_STAFF`, `ADMIN` | Delete own (or any for Admin) |

## Complaints & Acknowledgements (`/api/complaints`)
| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/complaints` | Authenticated | Respects `is_private` & hostel scoping; includes `upvote_count` |
| `POST` | `/api/complaints` | `STUDENT` | File complaint (auto-routes `MESS` → `MESS_STAFF`, else `MAINTENANCE`) |
| `POST` | `/api/complaints/:id/upvote` | `STUDENT` | Upvote another student's complaint (blocks self-upvote) |
| `POST` | `/api/complaints/:id/acknowledge` | `WARDEN`, `MAINTENANCE`, `MESS_STAFF`, `ADMIN` | Acknowledge & notify student |

## Shared Resource Booking (`/api/resources`)
| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/resources/facilities` | Authenticated | Facilities & active units |
| `GET` | `/api/resources/slots?kind=&date=` | Authenticated | List slots |
| `POST` | `/api/resources/book` | `STUDENT` | Atomic reservation (`{ slotId }`) |
| `POST` | `/api/resources/bookings/:id/cancel` | `STUDENT` | Cancel booking & decrement slot count |

## Student Forum (`/api/forum`)
| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/forum?topic=` | Authenticated | List non-hidden posts (`GENERAL`, `CAB_SHARING`, `DISCUSSION`, `LOST_FOUND`, `HELP`) |
| `POST` | `/api/forum` | `STUDENT` | Create post (supports `metadata` JSON) |
| `GET` | `/api/forum/:postId/comments` | Authenticated | List comments |
| `POST` | `/api/forum/:postId/comments` | Authenticated | Add comment |
| `POST` | `/api/forum/:postId/report` | Authenticated | Report post (auto-hides after 3 distinct reports) |

## Laundry Management (`/api/laundry`)
| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/laundry` | Authenticated | Student's own orders or staff queue |
| `POST` | `/api/laundry` | `STUDENT` | Create order reserving pickup + delivery slots & items |
| `PATCH` | `/api/laundry/:id/status` | `LAUNDRY_STAFF`, `ADMIN` | Advance order status & notify student |
| `POST` | `/api/laundry/:id/rating` | `STUDENT` | Rate delivered order (1–5) |

## Safety & Security (`/api/safety`)
| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| `POST` | `/api/safety/sos` | `STUDENT` | Trigger SOS alert & send URGENT notifications |
| `PATCH` | `/api/safety/sos/:id` | `WARDEN`, `SECURITY`, `ADMIN` | `ACKNOWLEDGE` or `RESOLVE` SOS alert |
| `GET` / `POST` | `/api/safety/night-requests` | Auth / `STUDENT` | View or submit night security escort/request |
| `POST` | `/api/safety/visitors` | `STUDENT`, `SECURITY` | Create visitor request |
| `POST` | `/api/safety/visitors/:id/approve` | `WARDEN`, `ADMIN` | Approve visitor & generate QR pass |
| `GET` / `POST` | `/api/safety/broadcasts` | Auth / `WARDEN`, `ADMIN` | View active or send emergency broadcast |
| `POST` | `/api/safety/broadcasts/:id/ack` | Authenticated | Acknowledge broadcast ("I'm safe") |
| `POST` | `/api/safety/incidents` | Authenticated | Report security incident |
| `GET` | `/api/safety/emergency-contacts` | Authenticated | Campus/hostel helplines + student trusted contacts |
| `POST` | `/api/safety/trusted-contacts` | `STUDENT` | Add trusted contact (max 3) |

## Notifications & Admin
| Method | Path | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/notifications` | Authenticated | Latest 50 notifications |
| `POST` | `/api/notifications/:id/read` | Authenticated | Mark notification read |
| `GET` | `/api/admin/hostels` | Authenticated | List hostels |
| `GET` | `/api/admin/messes` | Authenticated | List messes |
| `POST` | `/api/admin/slots` | `ADMIN`, `WARDEN`, `MESS_STAFF`, `LAUNDRY_STAFF` | Create resource slot |
| `PATCH` | `/api/admin/slots/:id/block` | `ADMIN`, `WARDEN` | Block/unblock slot |
| `GET` | `/api/admin/audit-logs` | `ADMIN`, `WARDEN` | View latest 100 audit logs |

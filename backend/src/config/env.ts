import dotenv from "dotenv";
dotenv.config();

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  NODE_ENV: process.env.NODE_ENV ?? "development",
  FRONTEND_ORIGIN: process.env.FRONTEND_ORIGIN ?? "http://localhost:3000",
  DATABASE_URL:
    process.env.DATABASE_URL ??
    "postgresql://postgres:postgres@localhost:5432/hostelhub",
  SESSION_TTL_DAYS: Number(process.env.SESSION_TTL_DAYS ?? 7),
  COOKIE_SECURE: process.env.COOKIE_SECURE === "true",
  QR_ENCRYPTION_KEY:
    process.env.QR_ENCRYPTION_KEY ??
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
};

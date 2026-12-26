import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { pool } from "./config/db";
import { errorHandler } from "./middleware/errorHandler";

import authRoutes from "./routes/auth.routes";
import outpassRoutes from "./routes/outpass.routes";
import messRoutes from "./routes/mess.routes";
import announcementsRoutes from "./routes/announcements.routes";
import complaintsRoutes from "./routes/complaints.routes";
import resourcesRoutes from "./routes/resources.routes";
import forumRoutes from "./routes/forum.routes";
import laundryRoutes from "./routes/laundry.routes";
import safetyRoutes from "./routes/safety.routes";
import notificationsRoutes from "./routes/notifications.routes";
import adminRoutes from "./routes/admin.routes";

export const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.FRONTEND_ORIGIN,
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

app.get("/api/health", async (_req, res, next) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "postgresql" });
  } catch (err) {
    next(err);
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/outpass", outpassRoutes);
app.use("/api/mess", messRoutes);
app.use("/api/announcements", announcementsRoutes);
app.use("/api/complaints", complaintsRoutes);
app.use("/api/resources", resourcesRoutes);
app.use("/api/forum", forumRoutes);
app.use("/api/laundry", laundryRoutes);
app.use("/api/safety", safetyRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/admin", adminRoutes);

app.use(errorHandler);

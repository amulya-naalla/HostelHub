import type { PoolClient } from "pg";
import { query } from "../config/db";

interface NotifyInput {
  userId: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  priority?: "NORMAL" | "HIGH" | "URGENT";
}

export async function createNotification(
  input: NotifyInput,
  client?: PoolClient
): Promise<void> {
  const sql = `
    INSERT INTO notifications (user_id, type, title, body, link, priority)
    VALUES ($1, $2, $3, $4, $5, $6)
  `;
  const params = [
    input.userId,
    input.type,
    input.title,
    input.body,
    input.link ?? null,
    input.priority ?? "NORMAL",
  ];

  if (client) {
    await client.query(sql, params);
  } else {
    await query(sql, params);
  }
}

export async function notifyHostelStaff(
  hostelId: string,
  roles: string[],
  input: Omit<NotifyInput, "userId">,
  client?: PoolClient
): Promise<void> {
  const sql = `
    SELECT DISTINCT u.id
    FROM users u
    LEFT JOIN staff_assignments sa ON sa.user_id = u.id
    WHERE u.is_active = TRUE
      AND u.role = ANY($1::text[])
      AND (sa.hostel_id = $2 OR sa.hostel_id IS NULL)
  `;
  const { rows } = client
    ? await client.query<{ id: string }>(sql, [roles, hostelId])
    : await query<{ id: string }>(sql, [roles, hostelId]);
  await Promise.all(
    rows.map((r: { id: string }) =>
      createNotification({ ...input, userId: r.id }, client)
    )
  );
}

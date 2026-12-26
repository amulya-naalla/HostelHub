import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import { pool, withTransaction } from "../config/db";

async function main() {
  const sqlDir = path.resolve(__dirname, "../../sql");
  const schemaSql = fs.readFileSync(path.join(sqlDir, "001_schema.sql"), "utf8");
  const seedSql = fs.readFileSync(path.join(sqlDir, "002_seed.sql"), "utf8");
  const rlsAndIdxSql = fs.readFileSync(
    path.join(sqlDir, "003_supabase_rls_and_indexes.sql"),
    "utf8"
  );

  console.log("Applying 001_schema.sql...");
  await pool.query(schemaSql);
  console.log("Applying 002_seed.sql...");
  await pool.query(seedSql);
  console.log("Applying 003_supabase_rls_and_indexes.sql...");
  await pool.query(rlsAndIdxSql);

  // Seed default demo accounts if users table is empty
  const { rows } = await pool.query<{ count: string }>("SELECT COUNT(*) FROM users");
  if (Number(rows[0].count) === 0) {
    const hash = await bcrypt.hash("Demo@1234", 10);
    await withTransaction(async (client) => {
      const hostelId = "11111111-1111-1111-1111-111111111101";
      const messId = "22222222-2222-2222-2222-222222222201";

      const studentRes = await client.query<{ id: string }>(
        `INSERT INTO users (role, name, email, password_hash, phone)
         VALUES ('STUDENT', 'Aarav Sharma', 'student@hostelhub.local', $1, '+919876543210')
         RETURNING id`,
        [hash]
      );
      await client.query(
        `INSERT INTO student_profiles (user_id, hostel_id, mess_id, roll_no, room_no, parent_mobile)
         VALUES ($1, $2, $3, 'CS24B001', 'A-204', '+919876543200')`,
        [studentRes.rows[0].id, hostelId, messId]
      );

      const wardenRes = await client.query<{ id: string }>(
        `INSERT INTO users (role, name, email, password_hash, phone)
         VALUES ('WARDEN', 'Dr. Meera Nair', 'warden@hostelhub.local', $1, '+919876543211')
         RETURNING id`,
        [hash]
      );
      await client.query(
        `INSERT INTO staff_assignments (user_id, hostel_id, is_primary)
         VALUES ($1, $2, TRUE)`,
        [wardenRes.rows[0].id, hostelId]
      );

      await client.query(
        `INSERT INTO users (role, name, email, password_hash, phone) VALUES
         ('SECURITY', 'Ramesh Guard', 'security@hostelhub.local', $1, '+919876543212'),
         ('MESS_STAFF', 'Suresh Caterer', 'mess@hostelhub.local', $1, '+919876543213'),
         ('LAUNDRY_STAFF', 'Kiran Laundry', 'laundry@hostelhub.local', $1, '+919876543214'),
         ('MAINTENANCE', 'Vikram Tech', 'maintenance@hostelhub.local', $1, '+919876543215'),
         ('ADMIN', 'System Admin', 'admin@hostelhub.local', $1, '+919876543216')`,
        [hash]
      );
    });
    console.log("Seeded demo users (password: Demo@1234).");
  }

  console.log("Database initialization complete.");
  await pool.end();
}

main().catch((err) => {
  console.error("Failed to initialize database:", err);
  process.exit(1);
});

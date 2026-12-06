import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;
const connectionString = process.env.DATABASE_ADMIN_URL;

if (!connectionString) {
  throw new Error("Set DATABASE_ADMIN_URL before applying database migrations.");
}

const pool = new Pool({ connectionString, max: 1 });

try {
  const migration = await readFile(
    fileURLToPath(new URL("./migrations/001_register_sync.sql", import.meta.url)),
    "utf8",
  );
  await pool.query(migration);
  console.log("Register sync schema is ready.");
} finally {
  await pool.end();
}

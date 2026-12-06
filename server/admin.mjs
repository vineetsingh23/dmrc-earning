import pg from "pg";

const { Pool } = pg;
const connectionString = process.env.DATABASE_ADMIN_URL;
if (!connectionString) {
  throw new Error("Set DATABASE_ADMIN_URL before running device administration.");
}

const pool = new Pool({ connectionString, max: 1 });
const [command, deviceId, stationId] = process.argv.slice(2);

try {
  if (command === "devices") {
    const result = await pool.query(
      `SELECT d.id, d.status, d.station_id, s.name AS station_name,
              d.created_at, d.last_seen_at
         FROM approved_devices d
         LEFT JOIN stations s ON s.id = d.station_id
        ORDER BY d.created_at`,
    );
    console.table(result.rows);
  } else if (command === "stations") {
    const result = await pool.query("SELECT id, name FROM stations ORDER BY name");
    console.table(result.rows);
  } else if (command === "approve" && deviceId && stationId) {
    const result = await pool.query(
      `UPDATE approved_devices
          SET status = 'approved', station_id = $2
        WHERE id = $1
        RETURNING id, status, station_id`,
      [deviceId, stationId],
    );
    if (result.rowCount !== 1) throw new Error("Device ID is not registered.");
    console.table(result.rows);
  } else if (command === "revoke" && deviceId) {
    const result = await pool.query(
      `UPDATE approved_devices
          SET status = 'revoked', station_id = NULL
        WHERE id = $1
        RETURNING id, status`,
      [deviceId],
    );
    if (result.rowCount !== 1) throw new Error("Device ID is not registered.");
    console.table(result.rows);
  } else {
    throw new Error(
      "Usage: npm run devices -- devices | stations | approve <device-id> <station-id> | revoke <device-id>",
    );
  }
} finally {
  await pool.end();
}

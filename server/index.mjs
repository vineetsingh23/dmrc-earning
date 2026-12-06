import { createHmac, createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  deviceIdOfPublicKey,
  issueSessionToken,
  readSessionToken,
  verifyDeviceSignature,
} from "./auth.mjs";

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
const sessionSecret = process.env.DEVICE_SESSION_SECRET;
if (!databaseUrl) throw new Error("Set DATABASE_URL before starting the API.");
if (!sessionSecret || Buffer.byteLength(sessionSecret) < 32) {
  throw new Error("DEVICE_SESSION_SECRET must be at least 32 bytes.");
}

const pool = new Pool({ connectionString: databaseUrl, max: 10 });
const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 3001);
const sessionLifetimeMs = 12 * 60 * 60 * 1000;
const appDirectory = fileURLToPath(new URL("..", import.meta.url));
const staticDirectory = resolve(appDirectory, "dist");
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(value));
}

async function readJson(request, maxBytes = 5 * 1024 * 1024) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > maxBytes) throw new HttpError(413, "Request body is too large.");
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
}

function publicDeviceRecord(row) {
  return {
    deviceId: row.id,
    status: row.status,
    station: row.station_id
      ? {
          id: row.station_id,
          name: row.station_name,
          hasSv4Recharge: row.has_sv4_recharge,
          hasParking: row.has_parking,
        }
      : undefined,
  };
}

async function findDevice(deviceId) {
  const result = await pool.query(
    `SELECT d.id, d.status, d.station_id, s.name AS station_name,
            s.has_sv4_recharge, s.has_parking
       FROM approved_devices d
       LEFT JOIN stations s ON s.id = d.station_id
      WHERE d.id = $1`,
    [deviceId],
  );
  return result.rows[0];
}

function bearerToken(request) {
  const match = /^Bearer ([^\s]+)$/.exec(request.headers.authorization ?? "");
  return match?.[1];
}

async function requireSession(request) {
  const claims = readSessionToken(bearerToken(request), sessionSecret);
  if (!claims) throw new HttpError(401, "Session expired. Reconnect this device.");

  const result = await pool.query(
    `SELECT 1
       FROM approved_devices
      WHERE id = $1 AND status = 'approved' AND station_id = $2`,
    [claims.deviceId, claims.stationId],
  );
  if (result.rowCount !== 1) {
    throw new HttpError(403, "This device is no longer approved for this station.");
  }
  return claims;
}

async function registerDevice(request, response) {
  const body = await readJson(request, 32 * 1024);
  let expectedId;
  try {
    expectedId = deviceIdOfPublicKey(body.publicKey);
  } catch {
    throw new HttpError(400, "A valid P-256 device public key is required.");
  }
  if (body.deviceId !== expectedId) {
    throw new HttpError(400, "Device ID does not match the public key.");
  }

  await pool.query(
    `INSERT INTO approved_devices (id, public_key, last_seen_at)
     VALUES ($1, $2::jsonb, now())
     ON CONFLICT (id) DO UPDATE SET last_seen_at = now()`,
    [expectedId, JSON.stringify(body.publicKey)],
  );
  const device = await findDevice(expectedId);
  sendJson(response, 200, publicDeviceRecord(device));
}

async function createDeviceChallenge(deviceId, response) {
  const device = await findDevice(deviceId);
  if (!device) throw new HttpError(404, "Device has not been registered.");
  if (device.status !== "approved" || !device.station_id) {
    sendJson(response, 200, publicDeviceRecord(device));
    return;
  }

  const nonce = randomBytes(32).toString("base64url");
  const nonceHash = createHash("sha256").update(nonce).digest("hex");
  await pool.query("DELETE FROM device_challenges WHERE expires_at < now()");
  await pool.query(
    `INSERT INTO device_challenges (nonce_hash, device_id, expires_at)
     VALUES ($1, $2, now() + interval '5 minutes')`,
    [nonceHash, deviceId],
  );
  sendJson(response, 200, { status: "approved", nonce });
}

async function createSession(request, response) {
  const body = await readJson(request, 32 * 1024);
  if (
    typeof body.deviceId !== "string" ||
    typeof body.nonce !== "string" ||
    typeof body.signature !== "string"
  ) {
    throw new HttpError(400, "Device ID, challenge, and signature are required.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deviceResult = await client.query(
      `SELECT id, public_key, station_id
         FROM approved_devices
        WHERE id = $1 AND status = 'approved' AND station_id IS NOT NULL
        FOR UPDATE`,
      [body.deviceId],
    );
    const device = deviceResult.rows[0];
    if (!device) throw new HttpError(403, "This device is not approved.");
    if (!verifyDeviceSignature(device.public_key, body.nonce, body.signature)) {
      throw new HttpError(401, "Device proof was invalid.");
    }

    const nonceHash = createHash("sha256").update(body.nonce).digest("hex");
    const challenge = await client.query(
      `DELETE FROM device_challenges
        WHERE nonce_hash = $1 AND device_id = $2 AND expires_at > now()
        RETURNING nonce_hash`,
      [nonceHash, device.id],
    );
    if (challenge.rowCount !== 1) {
      throw new HttpError(401, "Device challenge expired or was already used.");
    }

    await client.query(
      "UPDATE approved_devices SET last_seen_at = now() WHERE id = $1",
      [device.id],
    );
    await client.query("COMMIT");

    const expiresAt = Date.now() + sessionLifetimeMs;
    const token = issueSessionToken(
      { deviceId: device.id, stationId: device.station_id, expiresAt },
      sessionSecret,
    );
    const approvedDevice = await findDevice(device.id);
    sendJson(response, 200, {
      token,
      expiresAt,
      station: publicDeviceRecord(approvedDevice).station,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function readStationState(request, response) {
  const session = await requireSession(request);
  const result = await pool.query(
    `SELECT revision, state
       FROM station_registers
      WHERE station_id = $1`,
    [session.stationId],
  );
  const row = result.rows[0];
  sendJson(response, 200, {
    revision: row ? Number(row.revision) : 0,
    state: row?.state ?? null,
  });
}

async function writeStationState(request, response) {
  const session = await requireSession(request);
  const body = await readJson(request);
  if (
    !Number.isSafeInteger(body.expectedRevision) ||
    body.expectedRevision < 0 ||
    body.state === null ||
    typeof body.state !== "object" ||
    Array.isArray(body.state)
  ) {
    throw new HttpError(400, "Expected a register state and non-negative revision.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let result;
    if (body.expectedRevision === 0) {
      result = await client.query(
        `INSERT INTO station_registers
           (station_id, revision, state, updated_by, updated_at)
         VALUES ($1, 1, $2::jsonb, $3, now())
         ON CONFLICT (station_id) DO NOTHING
         RETURNING revision`,
        [session.stationId, JSON.stringify(body.state), session.deviceId],
      );
    } else {
      result = await client.query(
        `UPDATE station_registers
            SET revision = revision + 1, state = $3::jsonb,
                updated_by = $4, updated_at = now()
          WHERE station_id = $1 AND revision = $2
          RETURNING revision`,
        [
          session.stationId,
          body.expectedRevision,
          JSON.stringify(body.state),
          session.deviceId,
        ],
      );
    }

    if (result.rowCount !== 1) {
      const current = await client.query(
        "SELECT revision FROM station_registers WHERE station_id = $1",
        [session.stationId],
      );
      await client.query("ROLLBACK");
      sendJson(response, 409, {
        error: "STALE_REVISION",
        message: "Another PC saved this station. Local edits were kept; reload or contact the administrator before syncing again.",
        currentRevision: Number(current.rows[0]?.revision ?? 0),
      });
      return;
    }

    await client.query("COMMIT");
    sendJson(response, 200, { revision: Number(result.rows[0].revision) });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function serveStatic(request, response, pathname) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    throw new HttpError(404, "Not found.");
  }
  if (!existsSync(staticDirectory)) {
    throw new HttpError(503, "Build the frontend before starting the app server.");
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    throw new HttpError(400, "Invalid URL path.");
  }
  const candidate = resolve(staticDirectory, `.${decodedPath}`);
  if (candidate !== staticDirectory && !candidate.startsWith(`${staticDirectory}${sep}`)) {
    throw new HttpError(404, "Not found.");
  }

  const filePath =
    existsSync(candidate) && statSync(candidate).isFile()
      ? candidate
      : resolve(staticDirectory, "index.html");
  if (!existsSync(filePath)) throw new HttpError(404, "Not found.");

  response.writeHead(200, {
    "Cache-Control": filePath.endsWith("index.html")
      ? "no-cache"
      : "public, max-age=31536000, immutable",
    "Content-Type":
      contentTypes[extname(filePath)] ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
  });
  if (request.method === "HEAD") response.end();
  else createReadStream(filePath).pipe(response);
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  try {
    if (url.pathname === "/api/health" && request.method === "GET") {
      await pool.query("SELECT 1");
      sendJson(response, 200, { status: "ok" });
      return;
    }
    if (url.pathname === "/api/devices/register" && request.method === "POST") {
      await registerDevice(request, response);
      return;
    }
    const deviceRoute = /^\/api\/devices\/([a-f0-9]{64})$/.exec(url.pathname);
    if (deviceRoute && request.method === "GET") {
      const device = await findDevice(deviceRoute[1]);
      if (!device) throw new HttpError(404, "Device has not been registered.");
      sendJson(response, 200, publicDeviceRecord(device));
      return;
    }
    const challengeRoute =
      /^\/api\/devices\/([a-f0-9]{64})\/challenge$/.exec(url.pathname);
    if (challengeRoute && request.method === "POST") {
      await createDeviceChallenge(challengeRoute[1], response);
      return;
    }
    if (url.pathname === "/api/auth/session" && request.method === "POST") {
      await createSession(request, response);
      return;
    }
    if (url.pathname === "/api/register/state" && request.method === "GET") {
      await readStationState(request, response);
      return;
    }
    if (url.pathname === "/api/register/state" && request.method === "PUT") {
      await writeStationState(request, response);
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      throw new HttpError(404, "Not found.");
    }
    await serveStatic(request, response, url.pathname);
  } catch (error) {
    if (error instanceof HttpError) {
      sendJson(response, error.status, {
        error: error.details ?? "REQUEST_FAILED",
        message: error.message,
      });
      return;
    }
    console.error("Request failed:", error);
    sendJson(response, 500, {
      error: "INTERNAL_ERROR",
      message: "The server could not complete the request.",
    });
  }
});

server.listen(port, host, () => {
  console.log(`DMRC Earning server listening on http://${host}:${port}`);
});

async function shutdown() {
  server.close();
  await pool.end();
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

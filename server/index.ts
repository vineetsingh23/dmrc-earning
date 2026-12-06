import { timingSafeEqual } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import {
  createChallengeStore, createSessionToken, deviceIdOfPublicKey, isValidSignature, loginMessage, readSessionToken, type SessionClaims,
} from './deviceAuth.ts';
import { hashEmployeePassword, isValidEmployeePassword, normalizeEmployeeId, verifyEmployeePassword } from './employeeAuth.ts';

const {
  SUPABASE_URL = process.env.VITE_SUPABASE_URL,
  SUPABASE_SECRET_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY,
  SESSION_SECRET,
  ADMIN_TOKEN,
  ALLOWED_ORIGIN = 'http://localhost:5173',
  PORT = '4000',
} = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY || !SESSION_SECRET || SESSION_SECRET.length < 16) {
  console.error('Set SUPABASE_URL, SUPABASE_SECRET_KEY and SESSION_SECRET (at least 16 characters) in server/.env');
  process.exit(1);
}
const sessionSecret = SESSION_SECRET;
const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const maxRecordsPerPush = 500;

const database = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const challenges = createChallengeStore();
const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: ALLOWED_ORIGIN.split(',') }));
app.use(express.json({ limit: '5mb' }));

type Handler = (request: Request, response: Response) => Promise<unknown>;
const handle = (handler: Handler) => (request: Request, response: Response, next: NextFunction) => { handler(request, response).catch(next); };
const text = (value: unknown, maxLength = 200) => (typeof value === 'string' && value.length > 0 && value.length <= maxLength ? value : undefined);

type DeviceAuthOutcome =
  | { status: 'approved'; deviceId: string; stationName: string }
  | { status: 'pending' | 'unregistered' | 'revoked'; deviceId: string }
  | { status: 'wrong-station'; deviceId: string; stationName: string }
  | { status: 'bad-request' | 'challenge-expired' | 'bad-signature' };

async function authenticateDevice(request: Request): Promise<DeviceAuthOutcome> {
  const publicKey = text(request.body?.publicKey, 500);
  const nonce = text(request.body?.nonce);
  const signature = text(request.body?.signature, 500);
  const requestedStation = request.body?.stationName === undefined ? undefined : text(request.body.stationName, 100);
  if (!publicKey || !nonce || !signature || (request.body?.stationName !== undefined && !requestedStation)) return { status: 'bad-request' };
  if (!challenges.consume(nonce)) return { status: 'challenge-expired' };

  const deviceId = deviceIdOfPublicKey(publicKey);
  if (!isValidSignature(publicKey, loginMessage(nonce, deviceId, requestedStation ?? ''), signature)) return { status: 'bad-signature' };

  const { data: device, error: deviceError } = await database
    .from('devices')
    .select('status, station_name')
    .eq('device_id', deviceId)
    .maybeSingle();
  if (deviceError) throw deviceError;

  if (!device) {
    if (!requestedStation) return { status: 'unregistered', deviceId };
    const { error } = await database.from('devices').upsert({
      device_id: deviceId,
      public_key: publicKey,
      requested_station: requestedStation,
      last_seen_at: new Date().toISOString(),
    }, { onConflict: 'device_id', ignoreDuplicates: true });
    if (error) throw error;
    return { status: 'pending', deviceId };
  }

  const deviceUpdate: { last_seen_at: string; requested_station?: string } = { last_seen_at: new Date().toISOString() };
  if (device.status === 'pending' && requestedStation) deviceUpdate.requested_station = requestedStation;
  const { error: updateError } = await database.from('devices').update(deviceUpdate).eq('device_id', deviceId);
  if (updateError) throw updateError;

  if (device.status === 'revoked') return { status: 'revoked', deviceId };
  if (device.status !== 'approved' || !device.station_name) return { status: 'pending', deviceId };
  if (requestedStation && requestedStation !== device.station_name) return { status: 'wrong-station', deviceId, stationName: device.station_name };
  return { status: 'approved', deviceId, stationName: device.station_name };
}

function sendDeviceFailure(response: Response, outcome: DeviceAuthOutcome): boolean {
  if (outcome.status === 'approved') return false;
  const statusCode = outcome.status === 'pending' ? 202
    : outcome.status === 'unregistered' ? 404
      : outcome.status === 'bad-signature' ? 401
        : outcome.status === 'revoked' || outcome.status === 'wrong-station' ? 403 : 400;
  response.status(statusCode).json(outcome);
  return true;
}

function issueEmployeeSession(device: { deviceId: string; stationName: string }, employeeId: string) {
  const claims: SessionClaims = {
    ...device,
    employeeId,
    expiresAt: Date.now() + sessionLifetimeMs,
  };
  return {
    status: 'authenticated',
    employeeId,
    stationName: claims.stationName,
    token: createSessionToken(claims, sessionSecret),
    expiresAt: claims.expiresAt,
  };
}

// ---- approved device check and employee sign-in ----
app.post('/api/auth/challenge', (_request, response) => { response.json({ nonce: challenges.issue() }); });

app.post('/api/auth/device', handle(async (request, response) => {
  const outcome = await authenticateDevice(request);
  if (!sendDeviceFailure(response, outcome)) response.json(outcome);
}));

app.post('/api/auth/employee/register', handle(async (request, response) => {
  const device = await authenticateDevice(request);
  if (sendDeviceFailure(response, device)) return;
  if (device.status !== 'approved') return;
  if (!device.stationName || request.body?.stationName !== device.stationName) {
    return response.status(403).json({ status: 'wrong-station', deviceId: device.deviceId, stationName: device.stationName });
  }

  const employeeId = normalizeEmployeeId(request.body?.employeeId);
  const password = request.body?.password;
  if (!employeeId) return response.status(400).json({ status: 'invalid-employee-id' });
  if (!isValidEmployeePassword(password)) return response.status(400).json({ status: 'invalid-password', message: 'Password must be 8 to 128 characters.' });

  const credentials = await hashEmployeePassword(password);
  const { error } = await database.from('employee_accounts').insert({
    employee_id: employeeId,
    station_name: device.stationName,
    password_salt: credentials.salt,
    password_hash: credentials.hash,
  });
  if (error?.code === '23505') return response.status(409).json({ status: 'employee-id-taken' });
  if (error) throw error;
  response.status(201).json(issueEmployeeSession(device, employeeId));
}));

app.post('/api/auth/employee/login', handle(async (request, response) => {
  const device = await authenticateDevice(request);
  if (sendDeviceFailure(response, device)) return;
  if (device.status !== 'approved') return;
  if (!device.stationName || request.body?.stationName !== device.stationName) {
    return response.status(403).json({ status: 'wrong-station', deviceId: device.deviceId, stationName: device.stationName });
  }

  const employeeId = normalizeEmployeeId(request.body?.employeeId);
  const password = request.body?.password;
  if (!employeeId || typeof password !== 'string' || password.length > 128) return response.status(400).json({ status: 'bad-request' });

  const { data: employee, error } = await database
    .from('employee_accounts')
    .select('employee_id, station_name, password_salt, password_hash')
    .eq('employee_id', employeeId)
    .maybeSingle();
  if (error) throw error;
  const passwordMatches = employee
    && employee.station_name === device.stationName
    && await verifyEmployeePassword(password, employee.password_salt, employee.password_hash);
  if (!passwordMatches) return response.status(401).json({ status: 'invalid-credentials' });
  response.json(issueEmployeeSession(device, employeeId));
}));

// ---- data sync: only for an approved device, and only into the station it is bound to ----
async function sessionOf(request: Request, response: Response): Promise<SessionClaims | undefined> {
  const claims = readSessionToken((request.header('authorization') ?? '').replace(/^Bearer /, ''), sessionSecret);
  if (claims) {
    const { data, error } = await database
      .from('devices')
      .select('device_id')
      .eq('device_id', claims.deviceId)
      .eq('status', 'approved')
      .eq('station_name', claims.stationName)
      .maybeSingle();
    if (error) throw error;
    if (data) {
      const { data: employee, error: employeeError } = await database
        .from('employee_accounts')
        .select('employee_id')
        .eq('employee_id', claims.employeeId)
        .eq('station_name', claims.stationName)
        .maybeSingle();
      if (employeeError) throw employeeError;
      if (employee) return claims;
    }
  }
  response.status(401).json({ status: 'unauthorized' });
  return undefined;
}

app.post('/api/auth/refresh', handle(async (request, response) => {
  const claims = await sessionOf(request, response);
  if (!claims) return;
  const expiresAt = Date.now() + sessionLifetimeMs;
  response.json({
    status: 'authenticated',
    employeeId: claims.employeeId,
    stationName: claims.stationName,
    token: createSessionToken({ ...claims, expiresAt }, sessionSecret),
    expiresAt,
  });
}));

app.post('/api/sync/push', handle(async (request, response) => {
  const session = await sessionOf(request, response);
  if (!session) return;
  const records: unknown = request.body?.records;
  if (!Array.isArray(records) || records.length > maxRecordsPerPush) return response.status(400).json({ status: 'bad-request' });
  const rows: { record_id: string; store: string; payload: unknown; deleted: boolean; updated_at: number }[] = [];
  for (const record of records) {
    const recordId = text(record?.recordId, 200), store = text(record?.store, 50);
    if (!recordId || !store || typeof record.updatedAt !== 'number') return response.status(400).json({ status: 'bad-request' });
    rows.push({ record_id: recordId, store, payload: record.deleted ? null : record.value ?? null, deleted: record.deleted === true, updated_at: Math.round(record.updatedAt) });
  }
  if (rows.length) {
    const { error } = await database.rpc('sync_register_records', {
      p_station_name: session.stationName,
      p_device_id: session.deviceId,
      p_records: rows,
    });
    if (error) throw error;
  }
  response.json({ status: 'ok', accepted: rows.length });
}));

// ---- admin: list devices, approve one for a station, revoke one (header x-admin-token) ----
function isAdmin(request: Request, response: Response): boolean {
  const given = Buffer.from(request.header('x-admin-token') ?? ''), expected = Buffer.from(ADMIN_TOKEN ?? '');
  if (expected.length > 0 && given.length === expected.length && timingSafeEqual(given, expected)) return true;
  response.status(401).json({ status: 'unauthorized' });
  return false;
}

app.get('/api/admin/devices', handle(async (request, response) => {
  if (!isAdmin(request, response)) return;
  const { data, error } = await database
    .from('devices')
    .select('device_id, status, station_name, requested_station, label, created_at, approved_at, last_seen_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  response.json(data);
}));

app.post('/api/admin/devices/:deviceId/approve', handle(async (request, response) => {
  if (!isAdmin(request, response)) return;
  const stationName = text(request.body?.stationName, 100);
  if (!stationName) return response.status(400).json({ status: 'bad-request', message: 'stationName is required' });
  const updates: { status: string; station_name: string; approved_at: string; label?: string } = {
    status: 'approved',
    station_name: stationName,
    approved_at: new Date().toISOString(),
  };
  const label = text(request.body?.label, 100);
  if (label) updates.label = label;
  const { data, error } = await database
    .from('devices')
    .update(updates)
    .eq('device_id', request.params.deviceId)
    .select('device_id');
  if (error) throw error;
  response.status(data.length ? 200 : 404).json({ status: data.length ? 'approved' : 'not-found' });
}));

app.post('/api/admin/devices/:deviceId/revoke', handle(async (request, response) => {
  if (!isAdmin(request, response)) return;
  const { data, error } = await database
    .from('devices')
    .update({ status: 'revoked' })
    .eq('device_id', request.params.deviceId)
    .select('device_id');
  if (error) throw error;
  response.status(data.length ? 200 : 404).json({ status: data.length ? 'revoked' : 'not-found' });
}));

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  console.error(error);
  response.status(500).json({ status: 'server-error' });
});

app.listen(Number(PORT), () => console.log(`DMRC earning server listening on port ${PORT}`));

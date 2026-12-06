import { NetworkError, postJson } from './apiConfig';
import { getDeviceIdentity, signWithDeviceKey } from './deviceIdentity';
import { settingsStore } from './idb';

export interface StationSession {
  stationName: string;
  employeeId: string;
  deviceId: string;
  token: string;
  tokenExpiresAt: number;
  verifiedAt: number;
}

export type DeviceLoginOutcome =
  | { status: 'approved'; deviceId: string; stationName: string }
  | { status: 'pending'; deviceId: string }
  | { status: 'unregistered'; deviceId: string }
  | { status: 'revoked'; deviceId: string }
  | { status: 'wrong-station'; deviceId: string; boundStationName: string }
  | { status: 'offline' }
  | { status: 'error'; message: string };

export type EmployeeAuthResult =
  | { status: 'authenticated'; session: StationSession }
  | { status: 'error'; message: string };

const sessionKey = 'stationSession';
const tokenRefreshMarginMs = 60_000;

export const readStationSession = () => settingsStore.get<StationSession>(sessionKey);
export const clearStationSession = () => settingsStore.remove(sessionKey);

interface ChallengeResponse { nonce?: string }
interface AuthResponse {
  status?: string;
  deviceId?: string;
  stationName?: string;
  employeeId?: string;
  token?: string;
  expiresAt?: number;
  message?: string;
}

const loginMessage = (nonce: string, deviceId: string, stationName: string) => `dmrc-login|${nonce}|${deviceId}|${stationName}`;

async function postSignedDeviceRequest(path: string, stationName?: string, details: Record<string, string> = {}) {
  const identity = await getDeviceIdentity();
  const { body: challenge } = await postJson<ChallengeResponse>('/api/auth/challenge', {});
  if (!challenge.nonce) throw new Error('The server did not send a login challenge.');
  const signature = await signWithDeviceKey(loginMessage(challenge.nonce, identity.deviceId, stationName ?? ''));
  const result = await postJson<AuthResponse>(path, {
    ...details,
    publicKey: identity.publicKey,
    nonce: challenge.nonce,
    signature,
    ...(stationName ? { stationName } : {}),
  });
  return { ...result, identity };
}

export async function checkDeviceWithServer(stationName?: string): Promise<DeviceLoginOutcome> {
  try {
    const { body } = await postSignedDeviceRequest('/api/auth/device', stationName);
    switch (body.status) {
      case 'approved':
        return body.stationName
          ? { status: 'approved', deviceId: body.deviceId ?? '', stationName: body.stationName }
          : { status: 'error', message: 'The server did not identify this PC’s station.' };
      case 'pending': return { status: 'pending', deviceId: body.deviceId ?? '' };
      case 'unregistered': return { status: 'unregistered', deviceId: body.deviceId ?? '' };
      case 'revoked': return { status: 'revoked', deviceId: body.deviceId ?? '' };
      case 'wrong-station': return { status: 'wrong-station', deviceId: body.deviceId ?? '', boundStationName: body.stationName ?? '' };
      default: return { status: 'error', message: body.message ?? `The server refused the device (${body.status ?? 'unknown reason'}).` };
    }
  } catch (error) {
    if (error instanceof NetworkError) return { status: 'offline' };
    return { status: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}

async function authenticateEmployee(path: string, stationName: string, employeeId: string, password: string): Promise<EmployeeAuthResult> {
  try {
    const { body, identity } = await postSignedDeviceRequest(path, stationName, { employeeId, password });
    if (body.status !== 'authenticated' || !body.token || !body.stationName || !body.employeeId || !body.expiresAt) {
      const message = body.status === 'invalid-credentials' ? 'Employee ID or password is incorrect.'
        : body.status === 'employee-id-taken' ? 'That employee ID is already registered.'
          : body.status === 'invalid-employee-id' ? 'Use 1–50 letters, numbers, hyphens, or underscores for the employee ID.'
            : body.status === 'invalid-password' ? body.message ?? 'Password must be 8 to 128 characters.'
              : body.status === 'wrong-station' ? `This PC is approved for ${body.stationName ?? 'another station'}.`
                : body.message ?? `Sign-in failed (${body.status ?? 'unknown reason'}).`;
      return { status: 'error', message };
    }

    const session: StationSession = {
      stationName: body.stationName,
      employeeId: body.employeeId,
      deviceId: identity.deviceId,
      token: body.token,
      tokenExpiresAt: body.expiresAt,
      verifiedAt: Date.now(),
    };
    await settingsStore.set(sessionKey, session);
    return { status: 'authenticated', session };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}

export const loginEmployeeWithServer = (stationName: string, employeeId: string, password: string) =>
  authenticateEmployee('/api/auth/employee/login', stationName, employeeId, password);

export const registerEmployeeWithServer = (stationName: string, employeeId: string, password: string) =>
  authenticateEmployee('/api/auth/employee/register', stationName, employeeId, password);

export type TokenResult = { status: 'ok'; token: string } | { status: 'offline' } | { status: 'access-lost' };

export async function getValidToken(): Promise<TokenResult> {
  const session = await readStationSession();
  if (!session) return { status: 'access-lost' };
  if (session.tokenExpiresAt - Date.now() > tokenRefreshMarginMs) return { status: 'ok', token: session.token };

  try {
    const { httpStatus, body } = await postJson<AuthResponse>('/api/auth/refresh', {}, session.token);
    if (httpStatus === 401) return { status: 'access-lost' };
    if (httpStatus !== 200 || !body.token || !body.expiresAt) return { status: 'offline' };
    const refreshed: StationSession = { ...session, token: body.token, tokenExpiresAt: body.expiresAt, verifiedAt: Date.now() };
    await settingsStore.set(sessionKey, refreshed);
    return { status: 'ok', token: refreshed.token };
  } catch (error) {
    if (error instanceof NetworkError) return { status: 'offline' };
    throw error;
  }
}

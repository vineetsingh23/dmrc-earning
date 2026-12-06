import type { DeviceIdentity } from "./deviceIdentity";
import { signDeviceChallenge } from "./deviceIdentity";
import type { RegisterState, StationRecord } from "./registerTypes";

export interface DeviceSession {
  token: string;
  expiresAt: number;
  station: StationRecord;
}

export type DeviceStatus =
  | { status: "pending" | "revoked"; deviceId: string }
  | { status: "approved"; deviceId: string; session: DeviceSession };

export interface RemoteRegisterState {
  revision: number;
  state: RegisterState | null;
}

export class ServerApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly currentRevision?: number;

  constructor(
    message: string,
    status: number,
    code?: string,
    currentRevision?: number,
  ) {
    super(message);
    this.name = "ServerApiError";
    this.status = status;
    this.code = code;
    this.currentRevision = currentRevision;
  }
}

async function requestJson<Result>(
  path: string,
  init?: RequestInit,
): Promise<Result> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
    });
  } catch {
    throw new Error("The register server is not reachable.");
  }

  const payload = (await response.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
    currentRevision?: number;
  };
  if (!response.ok) {
    throw new ServerApiError(
      payload.message ?? `Server request failed (${response.status}).`,
      response.status,
      payload.error,
      payload.currentRevision,
    );
  }
  return payload as Result;
}

export async function registerAndAuthenticateDevice(
  identity: DeviceIdentity,
): Promise<DeviceStatus> {
  const registration = await requestJson<{
    deviceId: string;
    status: "pending" | "approved" | "revoked";
  }>("/api/devices/register", {
    method: "POST",
    body: JSON.stringify({
      deviceId: identity.deviceId,
      publicKey: identity.publicKey,
    }),
  });

  if (registration.status !== "approved") {
    return { status: registration.status, deviceId: identity.deviceId };
  }

  const challenge = await requestJson<
    { status: "pending" | "revoked" } | { status: "approved"; nonce: string }
  >(`/api/devices/${identity.deviceId}/challenge`, { method: "POST" });
  if (challenge.status !== "approved") {
    return { status: challenge.status, deviceId: identity.deviceId };
  }

  const signature = await signDeviceChallenge(identity, challenge.nonce);
  const session = await requestJson<DeviceSession>("/api/auth/session", {
    method: "POST",
    body: JSON.stringify({
      deviceId: identity.deviceId,
      nonce: challenge.nonce,
      signature,
    }),
  });
  return {
    status: "approved",
    deviceId: identity.deviceId,
    session,
  };
}

export function readRemoteRegisterState(
  token: string,
): Promise<RemoteRegisterState> {
  return requestJson("/api/register/state", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function writeRemoteRegisterState(
  token: string,
  expectedRevision: number,
  state: RegisterState,
): Promise<{ revision: number }> {
  return requestJson("/api/register/state", {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ expectedRevision, state }),
  });
}

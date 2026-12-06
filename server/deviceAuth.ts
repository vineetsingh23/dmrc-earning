// Device identity and session tokens. Only Node's own crypto is used, so this file has no dependencies.
import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto';

// ---- device identity ----
// The browser creates an ECDSA P-256 key pair that never leaves that browser profile. The device id is derived from
// the public key, so a PC cannot claim the id of another PC without owning its private key.
export const deviceIdOfPublicKey = (publicKeyBase64: string) =>
  createHash('sha256').update(Buffer.from(publicKeyBase64, 'base64')).digest('hex').slice(0, 32);

// the text the browser signs to prove it holds the private key (it is the same text on both sides)
export const loginMessage = (nonce: string, deviceId: string, stationName: string) => `dmrc-login|${nonce}|${deviceId}|${stationName}`;

export function isValidSignature(publicKeyBase64: string, message: string, signatureBase64: string): boolean {
  try {
    const publicKey = createPublicKey({ key: Buffer.from(publicKeyBase64, 'base64'), format: 'der', type: 'spki' });
    // the browser's WebCrypto produces the raw r||s form (ieee-p1363), not DER
    return verify('sha256', Buffer.from(message), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signatureBase64, 'base64'));
  } catch {
    return false;
  }
}

// ---- one-time login challenges ----
const challengeLifetimeMs = 2 * 60 * 1000;
const maxOutstandingChallenges = 5000;   // the challenge address is public; this keeps its memory use bounded

export function createChallengeStore(now: () => number = Date.now) {
  const issued = new Map<string, number>();
  return {
    issue(): string {
      for (const [nonce, expiresAt] of issued) if (expiresAt < now()) issued.delete(nonce);   // forget old ones
      while (issued.size >= maxOutstandingChallenges) issued.delete(issued.keys().next().value!);   // drop the oldest
      const nonce = randomBytes(24).toString('base64url');
      issued.set(nonce, now() + challengeLifetimeMs);
      return nonce;
    },
    // true once per nonce: a challenge cannot be used twice
    consume(nonce: string): boolean {
      const expiresAt = issued.get(nonce);
      issued.delete(nonce);
      return expiresAt !== undefined && expiresAt >= now();
    },
  };
}

// ---- session tokens (HMAC signed, like a minimal JWT) ----
export interface SessionClaims { deviceId: string; employeeId: string; stationName: string; expiresAt: number }

const sign = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest('base64url');

export function createSessionToken(claims: SessionClaims, secret: string): string {
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

export function readSessionToken(token: string, secret: string, now: () => number = Date.now): SessionClaims | undefined {
  const [body, signature] = token.split('.');
  if (!body || !signature) return undefined;
  const expected = Buffer.from(sign(body, secret)), given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return undefined;
  try {
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString()) as SessionClaims;
    return typeof claims.deviceId === 'string'
      && typeof claims.employeeId === 'string'
      && typeof claims.stationName === 'string'
      && typeof claims.expiresAt === 'number'
      && claims.expiresAt > now()
      ? claims
      : undefined;
  } catch {
    return undefined;
  }
}

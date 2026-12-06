import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const passwordHashLength = 64;

function derivePasswordHash(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, passwordHashLength, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

export function normalizeEmployeeId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const employeeId = value.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9_-]{0,49}$/.test(employeeId) ? employeeId : undefined;
}

export function isValidEmployeePassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 8 && value.length <= 128;
}

export async function hashEmployeePassword(password: string): Promise<{ salt: string; hash: string }> {
  const salt = randomBytes(16);
  const hash = await derivePasswordHash(password, salt);
  return { salt: salt.toString('base64url'), hash: hash.toString('base64url') };
}

export async function verifyEmployeePassword(password: string, encodedSalt: string, encodedHash: string): Promise<boolean> {
  const salt = Buffer.from(encodedSalt, 'base64url');
  const expectedHash = Buffer.from(encodedHash, 'base64url');
  if (salt.length !== 16 || expectedHash.length !== passwordHashLength) return false;
  const actualHash = await derivePasswordHash(password, salt);
  return timingSafeEqual(expectedHash, actualHash);
}

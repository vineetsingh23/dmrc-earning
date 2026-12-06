import { settingsStore } from './idb';

// Every browser profile that opens the app gets its own key pair, created once and kept in IndexedDB.
// The private key is non-extractable: this PC can use it to sign, but nobody (not even the app) can read it out.
// The device id is a hash of the public key, so the server can check that an id belongs to the key that proves it.

interface StoredIdentity { privateKey: CryptoKey; publicKey: string; deviceId: string }
const identityKey = 'deviceIdentity';
const signingAlgorithm = { name: 'ECDSA', hash: 'SHA-256' } as const;

const toBase64 = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const toHex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map(byte => byte.toString(16).padStart(2, '0')).join('');

// must give the same value as deviceIdOfPublicKey in server/deviceAuth.ts
export const deviceIdOfPublicKeyBytes = async (publicKeyBytes: ArrayBuffer) =>
  toHex(await crypto.subtle.digest('SHA-256', publicKeyBytes)).slice(0, 32);

// the id as shown to people, in groups: 4F2A-91C0-...
export const formatDeviceId = (deviceId: string) => deviceId.toUpperCase().match(/.{1,4}/g)?.join('-') ?? deviceId;

let identityPromise: Promise<StoredIdentity> | undefined;

async function loadOrCreateIdentity(): Promise<StoredIdentity> {
  if (!globalThis.crypto?.subtle) throw new Error('This browser cannot create a device key. Open the app over https:// (or localhost).');
  const saved = await settingsStore.get<StoredIdentity>(identityKey);
  if (saved) return saved;
  const keyPair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const publicKeyBytes = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  const identity: StoredIdentity = { privateKey: keyPair.privateKey, publicKey: toBase64(publicKeyBytes), deviceId: await deviceIdOfPublicKeyBytes(publicKeyBytes) };
  await settingsStore.set(identityKey, identity);
  return identity;
}

export function getDeviceIdentity(): Promise<{ publicKey: string; deviceId: string }> {
  identityPromise ??= loadOrCreateIdentity();
  identityPromise.catch(() => { identityPromise = undefined; });   // a failure can be tried again
  return identityPromise;
}

export async function signWithDeviceKey(message: string): Promise<string> {
  await getDeviceIdentity();
  const { privateKey } = (await identityPromise)!;
  return toBase64(await crypto.subtle.sign(signingAlgorithm, privateKey, new TextEncoder().encode(message)));
}

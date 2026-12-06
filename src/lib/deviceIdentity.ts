import type { StationRecord } from "./registerTypes";

const databaseName = "dmrc-device-identity";
const storeName = "identity";
const currentIdentityKey = "current";
let identityPromise: Promise<DeviceIdentity> | undefined;

export interface DeviceIdentity {
  deviceId: string;
  publicKey: JsonWebKey;
  privateKey: CryptoKey;
  station?: StationRecord;
}

function openIdentityDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) {
        request.result.createObjectStore(storeName);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Could not open the device identity store."));
    request.onblocked = () =>
      reject(new Error("Device identity storage is blocked by another app tab."));
  });
}

function readIdentity(database: IDBDatabase): Promise<DeviceIdentity | undefined> {
  return new Promise((resolve, reject) => {
    const request = database
      .transaction(storeName, "readonly")
      .objectStore(storeName)
      .get(currentIdentityKey);
    request.onsuccess = () => resolve(request.result as DeviceIdentity | undefined);
    request.onerror = () =>
      reject(request.error ?? new Error("Could not read the device identity."));
  });
}

function writeIdentity(database: IDBDatabase, identity: DeviceIdentity): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).put(identity, currentIdentityKey);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Could not save the device identity."));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Saving the device identity was cancelled."));
  });
}

function deviceIdOf(publicKey: JsonWebKey): Promise<string> {
  const keyMaterial = `${publicKey.kty}:${publicKey.crv}:${publicKey.x}:${publicKey.y}`;
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(keyMaterial)).then(
    (digest) =>
      Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join(""),
  );
}

async function loadDeviceIdentity(): Promise<DeviceIdentity> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Device approval requires a secure HTTPS app connection.");
  }

  const database = await openIdentityDatabase();
  try {
    const savedIdentity = await readIdentity(database);
    if (savedIdentity) return savedIdentity;

    const keyPair = (await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const [exportedPublicKey, exportedPrivateKey] = await Promise.all([
      crypto.subtle.exportKey("jwk", keyPair.publicKey),
      crypto.subtle.exportKey("jwk", keyPair.privateKey),
    ]);
    const [deviceId, privateKey] = await Promise.all([
      deviceIdOf(exportedPublicKey),
      crypto.subtle.importKey(
        "jwk",
        exportedPrivateKey,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign"],
      ),
    ]);

    const identity: DeviceIdentity = {
      deviceId,
      publicKey: exportedPublicKey,
      privateKey,
    };
    await writeIdentity(database, identity);
    return identity;
  } finally {
    database.close();
  }
}

export function getDeviceIdentity(): Promise<DeviceIdentity> {
  if (!identityPromise) {
    identityPromise = loadDeviceIdentity();
    identityPromise.catch(() => {
      identityPromise = undefined;
    });
  }
  return identityPromise;
}

export async function cacheApprovedStation(
  identity: DeviceIdentity,
  station: StationRecord,
): Promise<DeviceIdentity> {
  const updatedIdentity = { ...identity, station };
  const database = await openIdentityDatabase();
  try {
    await writeIdentity(database, updatedIdentity);
  } finally {
    database.close();
  }
  return updatedIdentity;
}

export async function signDeviceChallenge(
  identity: DeviceIdentity,
  challenge: string,
): Promise<string> {
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    identity.privateKey,
    new TextEncoder().encode(challenge),
  );
  return btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

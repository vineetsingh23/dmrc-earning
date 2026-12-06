import assert from "node:assert/strict";
import { generateKeyPairSync, sign, webcrypto } from "node:crypto";
import test from "node:test";
import {
  deviceIdOfPublicKey,
  issueSessionToken,
  readSessionToken,
  verifyDeviceSignature,
} from "./auth.mjs";

const secret = "test-secret-with-sufficient-length";

test("device IDs are stable fingerprints of P-256 public keys", () => {
  const { publicKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const publicJwk = publicKey.export({ format: "jwk" });

  assert.equal(deviceIdOfPublicKey(publicJwk), deviceIdOfPublicKey(publicJwk));
  assert.match(deviceIdOfPublicKey(publicJwk), /^[a-f0-9]{64}$/);
});

test("device signatures verify against the enrolled public key", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const publicJwk = publicKey.export({ format: "jwk" });
  const challenge = "test device challenge";
  const signature = sign("sha256", Buffer.from(challenge), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");

  assert.equal(verifyDeviceSignature(publicJwk, challenge, signature), true);
  assert.equal(verifyDeviceSignature(publicJwk, "different", signature), false);
});

test("Web Crypto device signatures use the server's accepted encoding", async () => {
  const keyPair = await webcrypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const publicJwk = await webcrypto.subtle.exportKey("jwk", keyPair.publicKey);
  const challenge = "browser-compatible challenge";
  const signature = await webcrypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    keyPair.privateKey,
    new TextEncoder().encode(challenge),
  );
  const encodedSignature = Buffer.from(signature).toString("base64url");

  assert.equal(
    verifyDeviceSignature(publicJwk, challenge, encodedSignature),
    true,
  );
});

test("session tokens reject tampering and expired sessions", () => {
  const claims = {
    deviceId: "device-1",
    stationId: "station-1",
    expiresAt: 2_000,
  };
  const token = issueSessionToken(claims, secret);

  assert.deepEqual(readSessionToken(token, secret, 1_000), claims);
  assert.equal(readSessionToken(token, secret, 2_000), undefined);
  assert.equal(readSessionToken(`${token}x`, secret, 1_000), undefined);
});

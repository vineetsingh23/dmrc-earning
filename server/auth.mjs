import {
  createHash,
  createHmac,
  createPublicKey,
  timingSafeEqual,
  verify,
} from "node:crypto";

export function deviceIdOfPublicKey(publicKey) {
  if (
    publicKey?.kty !== "EC" ||
    publicKey?.crv !== "P-256" ||
    typeof publicKey.x !== "string" ||
    typeof publicKey.y !== "string"
  ) {
    throw new Error("A P-256 public key is required.");
  }

  createPublicKey({ key: publicKey, format: "jwk" });
  return createHash("sha256")
    .update(`${publicKey.kty}:${publicKey.crv}:${publicKey.x}:${publicKey.y}`)
    .digest("hex");
}

export function verifyDeviceSignature(publicKey, message, encodedSignature) {
  try {
    const signature = Buffer.from(encodedSignature, "base64url");
    return verify(
      "sha256",
      Buffer.from(message, "utf8"),
      {
        key: createPublicKey({ key: publicKey, format: "jwk" }),
        dsaEncoding: "ieee-p1363",
      },
      signature,
    );
  } catch {
    return false;
  }
}

export function issueSessionToken(claims, secret) {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

export function readSessionToken(token, secret, now = Date.now()) {
  const [payload, signature, extra] = String(token ?? "").split(".");
  if (!payload || !signature || extra) return undefined;

  const expected = createHmac("sha256", secret)
    .update(payload)
    .digest();
  const received = Buffer.from(signature, "base64url");
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  ) {
    return undefined;
  }

  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof claims.deviceId !== "string" ||
      typeof claims.stationId !== "string" ||
      typeof claims.expiresAt !== "number" ||
      claims.expiresAt <= now
    ) {
      return undefined;
    }
    return claims;
  } catch {
    return undefined;
  }
}

import { webcrypto } from 'node:crypto';
import assert from 'node:assert/strict';
import { createChallengeStore, createSessionToken, deviceIdOfPublicKey, isValidSignature, loginMessage, readSessionToken } from './deviceAuth.ts';

// what the browser does (WebCrypto), run here with Node's WebCrypto
const keys = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
const spki = Buffer.from(await webcrypto.subtle.exportKey('spki', keys.publicKey)).toString('base64');
const deviceId = deviceIdOfPublicKey(spki);
const store = createChallengeStore();
const nonce = store.issue();
const message = loginMessage(nonce, deviceId, 'Sector 62 Noida');
const signature = Buffer.from(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, new TextEncoder().encode(message))).toString('base64');

assert.equal(isValidSignature(spki, message, signature), true, 'valid signature accepted');
assert.equal(isValidSignature(spki, message + 'x', signature), false, 'tampered message rejected');
const other = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
const otherSpki = Buffer.from(await webcrypto.subtle.exportKey('spki', other.publicKey)).toString('base64');
assert.equal(isValidSignature(otherSpki, message, signature), false, 'other key rejected');
assert.equal(isValidSignature('garbage', message, signature), false, 'garbage key does not throw');
assert.equal(deviceId.length, 32);
assert.equal(store.consume(nonce), true); assert.equal(store.consume(nonce), false, 'nonce is single use');
let t = 1000; const timed = createChallengeStore(() => t); const n2 = timed.issue(); t += 3 * 60 * 1000; assert.equal(timed.consume(n2), false, 'expired nonce rejected');
const many = createChallengeStore(); const first = many.issue(); for (let i = 0; i < 5000; i++) many.issue(); assert.equal(many.consume(first), false, 'oldest challenge is dropped when too many are open');
const token = createSessionToken({ deviceId, employeeId: 'DMRC-1', stationName: 'X', expiresAt: Date.now() + 1000 }, 's3cret');
assert.equal(readSessionToken(token, 's3cret')?.stationName, 'X');
assert.equal(readSessionToken(token, 'wrong'), undefined, 'wrong secret rejected');
assert.equal(readSessionToken(token.slice(0, -2) + 'AA', 's3cret'), undefined, 'tampered token rejected');
assert.equal(readSessionToken(createSessionToken({ deviceId, employeeId: 'DMRC-1', stationName: 'X', expiresAt: 5 }, 's3cret'), 's3cret'), undefined, 'expired token rejected');
console.log('all device-auth checks passed');

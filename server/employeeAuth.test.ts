import assert from 'node:assert/strict';
import { hashEmployeePassword, isValidEmployeePassword, normalizeEmployeeId, verifyEmployeePassword } from './employeeAuth.ts';

assert.equal(normalizeEmployeeId(' dmrc-042 '), 'DMRC-042');
assert.equal(normalizeEmployeeId(''), undefined);
assert.equal(normalizeEmployeeId('id with spaces'), undefined);
assert.equal(isValidEmployeePassword('password123'), true);
assert.equal(isValidEmployeePassword('short'), false);
assert.equal(isValidEmployeePassword('x'.repeat(129)), false);

const credentials = await hashEmployeePassword('password123');
assert.notEqual(credentials.hash, 'password123');
assert.equal(await verifyEmployeePassword('password123', credentials.salt, credentials.hash), true);
assert.equal(await verifyEmployeePassword('wrong-password', credentials.salt, credentials.hash), false);
assert.equal(await verifyEmployeePassword('password123', 'invalid', credentials.hash), false);
console.log('all employee-auth checks passed');

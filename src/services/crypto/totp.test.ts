/**
 * Run with: npm run test:totp   (Node's built-in runner, no extra dependencies)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOtpauthUrl, generateBackupCodes, generateTotpSecret, verifyTotp } from './totp.ts';

// RFC 6238 appendix B: SHA-1 seed "12345678901234567890", base32-encoded.
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

test('accepts the RFC 6238 test vectors (last 6 digits)', async () => {
  assert.equal(await verifyTotp(RFC_SECRET, '287082', 59_000), true);
  assert.equal(await verifyTotp(RFC_SECRET, '081804', 1111111109_000), true);
  assert.equal(await verifyTotp(RFC_SECRET, '005924', 1234567890_000), true);
});

test('allows one 30-second step of clock drift but not two', async () => {
  assert.equal(await verifyTotp(RFC_SECRET, '287082', 59_000 + 30_000), true);
  assert.equal(await verifyTotp(RFC_SECRET, '287082', 59_000 + 90_000), false);
});

test('rejects wrong or malformed codes', async () => {
  assert.equal(await verifyTotp(RFC_SECRET, '000000', 59_000), false);
  assert.equal(await verifyTotp(RFC_SECRET, '28708', 59_000), false);
  assert.equal(await verifyTotp(RFC_SECRET, 'abcdef', 59_000), false);
});

test('generates a 32-character base32 secret', () => {
  assert.match(generateTotpSecret(), /^[A-Z2-7]{32}$/);
});

test('builds an otpauth link with issuer and account', () => {
  assert.equal(
    buildOtpauthUrl('ABC', 'me@example.com'),
    'otpauth://totp/Super%20Major%3Ame%40example.com?secret=ABC&issuer=Super%20Major&digits=6&period=30'
  );
});

test('generates unique XXXX-XXXX recovery codes', () => {
  const codes = generateBackupCodes();
  assert.equal(codes.length, 8);
  assert.equal(new Set(codes).size, 8);
  codes.forEach((c) => assert.match(c, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/));
});

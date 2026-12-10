import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { mintReceipt, newReadingId, openReading, readReceipt, readingMAC, RECEIPT_MS, sealReading } from './privateReadingCrypto';
const key = randomBytes(32);
const draft = newReadingId();
const id = newReadingId();
const iat = Date.now();
const voice = 'synthetic';
const first = 'First made-up segment.';
const complete = first + '\n\nA final made-up segment.';

test('a signed receipt binds displayed output, eligibility, draft, segment count and expiry', () => {
  const partial = mintReceipt(key, { id, draft, iat, voice, count: 1, final: false }, first)!;
  const final = mintReceipt(key, { id, draft, iat, voice, count: 2, final: true }, complete)!;
  assert.equal(readReceipt(key, partial, first)?.final, false);
  assert.equal(readReceipt(key, final, complete)?.final, true);
  assert.equal(readReceipt(key, final, complete)?.draft, draft);
  assert.equal(readReceipt(key, final, complete)?.count, 2);
  assert.equal(readReceipt(key, final, first), null);
  assert.equal(readReceipt(key, final, complete, iat + RECEIPT_MS), null);
  assert.equal(readReceipt(randomBytes(32), final, complete), null);
  assert.equal(readReceipt(key, final, complete.replace(first, 'Different segment')), null);
  assert.equal(mintReceipt(key, { id, draft: 'untrusted', iat, voice, count: 1, final: true }, complete), null);
});

test('encrypted pending and saved text are context-bound and tamper-evident', () => {
  const sealed = sealReading(key, 'saved:' + id, complete);
  assert.ok(!sealed.includes(complete));
  assert.notEqual(sealed, sealReading(key, 'saved:' + id, complete));
  assert.equal(openReading(key, 'saved:' + id, sealed), complete);
  assert.throws(() => openReading(key, 'pending:' + id, sealed));
  assert.throws(() => openReading(randomBytes(32), 'saved:' + id, sealed));
  assert.notEqual(readingMAC(key, 'code', id), readingMAC(key, 'receipt', id));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deadlineDateRange } from '../src/utils/deadlines.js';

// SH5: the server sends a range wide enough for any timezone.

test('range runs from yesterday to 3 days ahead (UTC)', () => {
  const range = deadlineDateRange(new Date('2026-12-02T18:00:00Z'));
  assert.deepEqual(range, { from: '2026-12-01', to: '2026-12-05' });
});

test('range crosses month and year boundaries', () => {
  const range = deadlineDateRange(new Date('2026-12-30T01:00:00Z'));
  assert.deepEqual(range, { from: '2026-12-29', to: '2027-01-02' });
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deadlineDueAt, timeLeftLabel, upcomingDeadlines } from '../src/lib/deadlines.js';

// SH5 acceptance criteria, checked against the notification rules.
// Dates are built in local time so the tests pass in any timezone.
const now = new Date('2026-12-02T18:00:00Z'); // 10:00 am PST, Dec 2

const item = (id, date) => ({ id, clubId: 'c1', clubName: 'Club', name: 'Apply', date });

test('a deadline later today is shown', () => {
  assert.deepEqual(upcomingDeadlines([item(1, '2026-12-02')], now).map((d) => d.id), [1]);
});

test('a deadline within 48 hours is shown, one further out is not', () => {
  // Dec 3 ends 38h from now; Dec 4 ends 62h from now.
  const shown = upcomingDeadlines([item(1, '2026-12-03'), item(2, '2026-12-04')], now);
  assert.deepEqual(shown.map((d) => d.id), [1]);
});

test('a deadline that has passed is not shown', () => {
  assert.deepEqual(upcomingDeadlines([item(1, '2026-12-01')], now), []);
});

test('deadlines are sorted soonest first', () => {
  const shown = upcomingDeadlines([item(2, '2026-12-03'), item(1, '2026-12-02')], now);
  assert.deepEqual(shown.map((d) => d.id), [1, 2]);
});

test('a deadline is due at 11:59 pm Los Angeles time', () => {
  assert.equal(deadlineDueAt('2026-12-02').toISOString(), '2026-12-03T07:59:59.999Z'); // PST
  assert.equal(deadlineDueAt('2027-04-01').toISOString(), '2027-04-02T06:59:59.999Z'); // PDT
});

test('time left reads in whole hours', () => {
  assert.equal(timeLeftLabel(new Date('2026-12-02T23:30:00Z'), now), 'Due in 5 hours');
  assert.equal(timeLeftLabel(new Date('2026-12-02T19:00:00Z'), now), 'Due in 1 hour');
  assert.equal(timeLeftLabel(new Date('2026-12-02T18:45:00Z'), now), 'Due in less than an hour');
});

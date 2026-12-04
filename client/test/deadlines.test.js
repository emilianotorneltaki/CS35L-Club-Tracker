import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deadlineDueAt, timeLeftLabel, upcomingDeadlines } from '../src/lib/deadlines.js';

// SH5 acceptance criteria, checked against the notification rules.
// Dates are built in local time so the tests pass in any timezone.
const now = new Date(2026, 11, 2, 10, 0); // Dec 2, 10:00am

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

test('a deadline is due at the end of its day', () => {
  const dueAt = deadlineDueAt('2026-12-02');
  assert.equal(dueAt.getDate(), 2);
  assert.equal(dueAt.getHours(), 23);
  assert.equal(dueAt.getMinutes(), 59);
});

test('time left reads in whole hours', () => {
  assert.equal(timeLeftLabel(new Date(2026, 11, 2, 15, 30), now), 'Due in 5 hours');
  assert.equal(timeLeftLabel(new Date(2026, 11, 2, 11, 0), now), 'Due in 1 hour');
  assert.equal(timeLeftLabel(new Date(2026, 11, 2, 10, 45), now), 'Due in less than an hour');
});

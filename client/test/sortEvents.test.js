import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortEvents } from '../src/lib/clubContent.js';

const ev = (id, date, created_at) => ({ id, name: id, date, description: '', created_at });

test('sorts by date first', () => {
  const sorted = sortEvents([
    ev('c', '2026-12-10', '2026-11-01T00:00:00+00:00'),
    ev('a', '2026-10-01', '2026-11-03T00:00:00+00:00'),
    ev('b', '2026-11-15', '2026-11-02T00:00:00+00:00'),
  ]);
  assert.deepEqual(sorted.map((e) => e.id), ['a', 'b', 'c']);
});

test('same date: earlier created_at first, like the server', () => {
  const sorted = sortEvents([
    ev('later', '2026-11-20', '2026-11-25T10:00:00.5+00:00'),
    ev('earlier', '2026-11-20', '2026-11-25T10:00:00.12+00:00'),
  ]);
  assert.deepEqual(sorted.map((e) => e.id), ['earlier', 'later']);
});

test('editing an event onto a busy date places it by created_at, not array position', () => {
  // "moved" was created first, then edited onto 2026-11-20 and swapped in at the end.
  const events = [
    ev('x', '2026-11-20', '2026-11-26T00:00:00+00:00'),
    ev('y', '2026-11-30', '2026-11-27T00:00:00+00:00'),
    ev('moved', '2026-11-20', '2026-11-24T00:00:00+00:00'),
  ];
  assert.deepEqual(sortEvents(events).map((e) => e.id), ['moved', 'x', 'y']);
});

test('does not mutate the input array', () => {
  const events = [ev('b', '2026-12-01'), ev('a', '2026-11-01')];
  sortEvents(events);
  assert.deepEqual(events.map((e) => e.id), ['b', 'a']);
});
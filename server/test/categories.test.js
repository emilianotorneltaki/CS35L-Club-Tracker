import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCategoryIds,
  validateClubCategories,
  rankClubs,
} from '../src/utils/categories.js';

// NH1 acceptance criteria, checked against the search rules.

const club = (id, name) => ({ id, name });

test('order of selected categories does not matter', () => {
  assert.deepEqual(parseCategoryIds('3,1'), parseCategoryIds([1, 3]));
});

test('junk and repeated category ids are dropped', () => {
  assert.deepEqual(parseCategoryIds('2,abc,2,-1,,5'), [2, 5]);
});

test('clubs matching no selected category are left out', () => {
  const ranked = rankClubs(
    [club('a', 'A'), club('b', 'B')],
    [1],
    new Map([['a', [1]], ['b', []]]),
    new Map(),
  );
  assert.deepEqual(ranked.map((c) => c.id), ['a']);
});

test('clubs matching the most categories come first', () => {
  const ranked = rankClubs(
    [club('a', 'A'), club('b', 'B')],
    [1, 2],
    new Map([['a', [1]], ['b', [1, 2]]]),
    new Map(),
  );
  assert.deepEqual(ranked.map((c) => c.id), ['b', 'a']);
});

test('ties go to the most saved club, then by name', () => {
  const clubs = [club('a', 'Alpha'), club('b', 'Beta'), club('c', 'Gamma')];
  const tags = new Map([['a', [1]], ['b', [1]], ['c', [1]]]);
  const saves = new Map([['c', 5]]);
  assert.deepEqual(rankClubs(clubs, [1], tags, saves).map((c) => c.id), ['c', 'a', 'b']);
});

test('a club can pick up to 3 categories', () => {
  assert.deepEqual(validateClubCategories({ categoryIds: [4, 1, 2] }).value, [1, 2, 4]);
  assert.match(validateClubCategories({ categoryIds: [1, 2, 3, 4] }).error, /at most 3/);
});

test('repeated or invalid categories are rejected', () => {
  assert.ok(validateClubCategories({ categoryIds: [1, 1] }).error);
  assert.ok(validateClubCategories({ categoryIds: ['x'] }).error);
  assert.ok(validateClubCategories({}).error);
});
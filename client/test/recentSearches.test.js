import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addRecentSearch } from '../src/lib/recentSearches.js';

// NH1: recent category searches.

test('a new search goes to the top', () => {
  assert.deepEqual(addRecentSearch([[1]], [2]), [[2], [1]]);
});

test('repeating a search in any order moves it to the top instead of duplicating', () => {
  assert.deepEqual(addRecentSearch([[1], [2, 3]], [3, 2]), [[2, 3], [1]]);
});

test('only the 5 most recent searches are kept', () => {
  const list = [[1], [2], [3], [4], [5]];
  assert.deepEqual(addRecentSearch(list, [6]), [[6], [1], [2], [3], [4]]);
});
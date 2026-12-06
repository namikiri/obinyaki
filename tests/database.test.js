import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { deckId } from '../src/js/database.js';

test('deck IDs match MD5 of exact UTF-8 titles, including long and non-ASCII input', () => {
  for (const title of ['', 'abc', 'Колода', 'колода', ' Колода ', '🎲'.repeat(100), 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'Я'.repeat(1000)]) {
    assert.equal(deckId(title), createHash('md5').update(title).digest('hex'));
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { validateDeck, drawCard } from '../src/js/cards.js';
const task = { action: 'Слова', task: 'Пример' };
const deck = () => ({ title: 'Тест', description: '', topics: [{ id: 1, title: 'Тема' }], tasks_5: [{ topic_id: 1, tasks: Array.from({ length: 5 }, () => ({ ...task })) }], tasks_6: [{ action: 'Жесты', action_description: 'Объясните жестами.', tasks: ['Пример'] }] });
test('validates both deck types', () => assert.equal(validateDeck(deck()).tasks_5.length, 1));
test('rejects broken cards and missing topics', () => {
  const value = deck(); value.tasks_5[0].tasks.pop(); assert.throws(() => validateDeck(value));
  const missing = deck(); missing.topics = []; assert.throws(() => validateDeck(missing));
  const special = deck(); special.tasks_6 = [null]; assert.throws(() => validateDeck(special));
});
test('draws every card once and handles exhaustion', () => {
  const cards = ['a', 'b', 'c']; let used = [];
  for (let i = 0; i < cards.length; i++) {
    const result = drawCard(cards, used, () => 0.99);
    assert.ok(!used.includes(result.index)); used = result.used;
    assert.equal(result.remaining, cards.length - i - 1);
  }
  assert.equal(drawCard(cards, used), null);
  assert.equal(drawCard([], []), null);
});

test('special cards accept one through six strings and require descriptions', () => {
  for (const count of [1, 6]) {
    const value = deck(); value.tasks_6[0].tasks = Array(count).fill('Пример');
    assert.doesNotThrow(() => validateDeck(value));
  }
  for (const tasks of [[], Array(7).fill('Пример'), [''], [null], 'Пример', [{ task: 'Пример' }]]) {
    const value = deck(); value.tasks_6[0].tasks = tasks;
    assert.throws(() => validateDeck(value));
  }
  const value = deck(); delete value.tasks_6[0].action_description;
  assert.throws(() => validateDeck(value));
});
test('blitz requires six words', () => {
  const value = deck(); value.tasks_6[0].action = 'Блиц';
  assert.throws(() => validateDeck(value));
  value.tasks_6[0].tasks = Array(6).fill('Пример');
  assert.doesNotThrow(() => validateDeck(value));
});

test('random value selects different available cards in both decks', () => {
  const value = deck();
  value.tasks_5 = Array.from({ length: 6 }, () => structuredClone(value.tasks_5[0]));
  value.tasks_6 = Array.from({ length: 6 }, () => structuredClone(value.tasks_6[0]));
  for (const cards of [value.tasks_5, value.tasks_6]) {
    for (let index = 0; index < cards.length; index++) {
      assert.equal(drawCard(cards, [], () => (index + 0.5) / cards.length).index, index);
    }
    assert.equal(drawCard(cards, [0, 2, 4], () => 0).index, 1);
    assert.equal(drawCard(cards, [0, 2, 4], () => 0.99).index, 5);
  }
});

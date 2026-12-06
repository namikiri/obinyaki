import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { validateDeck } from '../src/js/cards.js';

// tasks/index.json is generated automatically. Do not edit it manually.
// Edit tasks/cards/*.json, then run npm run gentasks.
export async function generateTasks(root = new URL('../', import.meta.url)) {
  const filenames = (await readdir(new URL('tasks/cards/', root)))
    .filter((name) => name.endsWith('.json')).sort();
  const decks = new Map();
  const index = [];
  for (const filename of filenames) {
    if (!/^[a-z0-9]+\.json$/.test(filename)) throw new Error(`Недопустимое имя файла: ${filename}`);
    let deck;
    try {
      deck = validateDeck(JSON.parse(await readFile(new URL(`tasks/cards/${filename}`, root), 'utf8')));
    } catch {
      throw new Error(`Набор ${filename} содержит некорректный JSON или не соответствует формату карточек.`);
    }
    decks.set(filename, deck);
    index.push({ title: deck.title, description: deck.description, filename, amount_5: deck.tasks_5.length, amount_6: deck.tasks_6.length });
  }
  // Write only after every deck passes validation; preserve the old index on errors.
  await writeFile(new URL('tasks/index.json', root), JSON.stringify(index, null, 2) + '\n');
  return { index, decks };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(new URL(process.argv[1], 'file://'))) {
  const { index } = await generateTasks();
  console.log(`Индекс tasks/index.json сформирован: ${index.length} наборов.`);
}

import { mkdir, readFile, writeFile, cp, rm, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { generateTasks } from './gentasks.js';
import { compileTemplate } from './templates.js';

const root = new URL('../', import.meta.url);
const path = (name) => new URL(name, root);
export async function build() {
  const { index, decks } = await generateTasks(root);
  const names = (await readdir(path('src/templates/'))).filter((name) => name.endsWith('.html') && name !== 'index.html').sort();
  const functions = [];
  const resetIcon = await readFile(path('src/assets/refresh-cw.svg'), 'utf8');
  const uploadIcon = await readFile(path('src/assets/file-plus.svg'), 'utf8');
  const deleteIcon = await readFile(path('src/assets/trash-2.svg'), 'utf8');
  const fileIcon = await readFile(path('src/assets/file-text.svg'), 'utf8');
  const globeIcon = await readFile(path('src/assets/globe.svg'), 'utf8');
  for (const filename of names) {
    const source = (await readFile(path(`src/templates/${filename}`), 'utf8'))
      .replace('{{{resetIcon}}}', resetIcon)
      .replace('{{{uploadIcon}}}', uploadIcon)
      .replace('{{{deleteIcon}}}', deleteIcon)
      .replace('{{{fileIcon}}}', fileIcon)
      .replace('{{{globeIcon}}}', globeIcon);
    functions.push(`${JSON.stringify(filename.slice(0, -5))}: ${compileTemplate(source, filename)}`);
  }
  const escape = `const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));`;
  const renderer = `${escape}\nconst templates = {\n${functions.join(',\n')}\n};\nconst render = (name, values) => templates[name](values);\n`;
  const cards = (await readFile(path('src/js/cards.js'), 'utf8')).replace(/^export /gm, '');
  const database = (await readFile(path('src/js/database.js'), 'utf8')).replace(/^export /gm, '');
  const main = (await readFile(path('src/js/main.js'), 'utf8'))
    .replace(/^import .*;\n/gm, '')
    .replace("new URL('../../', import.meta.url)", "new URL('./', import.meta.url)");
  const html = await readFile(path('src/templates/index.html'), 'utf8');
  await rm(path('dist/'), { recursive: true, force: true });
  await mkdir(path('dist/tasks/cards/'), { recursive: true });
  await writeFile(path('dist/index.html'), html);
  await writeFile(path('dist/main.js'), renderer + '\n' + cards + '\n' + database + '\n' + main);
  await cp(path('src/style.css'), path('dist/style.css'));
  await cp(path('src/assets/fonts/'), path('dist/assets/fonts/'), { recursive: true });
  await cp(path('src/assets/icons/'), path('dist/assets/icons/'), { recursive: true });
  await cp(path('src/assets/icons/favicon.ico'), path('dist/favicon.ico'));
  await writeFile(path('dist/tasks/index.json'), JSON.stringify(index));
  for (const [filename, deck] of decks) await writeFile(path(`dist/tasks/cards/${filename}`), JSON.stringify(deck));
  console.log(`Собрано в ${fileURLToPath(path('dist/'))}: ${decks.size} наборов.`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build();

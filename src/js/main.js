import { validateDeck, drawCard } from './cards.js';
import { deckId, listSavedDecks, getSavedDeck, saveDeck, deleteSavedDeck } from './database.js';

const app = document.querySelector('#app');
const base = new URL('../../', import.meta.url);
const dropOverlay = document.querySelector('#drop-overlay');
const resetDialog = document.querySelector('#reset-dialog');
function confirmAction(title, description, label) {
  hideDropOverlay();
  resetDialog.querySelector('h2').textContent = title;
  resetDialog.querySelector('p').textContent = description;
  resetDialog.querySelector('[data-reset-confirm]').textContent = label;
  return new Promise((resolve) => {
    let confirmed = false;
    const click = (event) => {
      if (event.target.closest('[data-reset-confirm]')) { confirmed = true; resetDialog.close(); }
      else if (event.target.closest('[data-reset-cancel]')) resetDialog.close();
    };
    resetDialog.addEventListener('click', click);
    resetDialog.addEventListener('close', () => {
      resetDialog.removeEventListener('click', click);
      resolve(confirmed);
    }, { once: true });
    resetDialog.showModal();
  });
}
let gameMode = false, dragDepth = 0;
function hideDropOverlay() {
  dragDepth = 0;
  dropOverlay.hidden = true;
}
let deck, key, progress, catalogue = [], catalogueError = '', storageWarning = '', uploadError = '', loading = true;
let databaseWarning = '';
const uploadedDecks = [];
function screen(content, back) {
  app.innerHTML = render('header', { back }) + content + render('footer');
  app.querySelector('h1')?.setAttribute('tabindex', '-1');
  app.querySelector('h1')?.focus();
}
function home() {
  gameMode = false;
  hideDropOverlay();
  screen(render('home'));
}
function sets() {
  gameMode = true;
  const disabled = loading ? 'disabled' : '';
  screen(render('sets', {
    sets: [
      ...catalogue.map((item, index) => ({ ...item, action: `set:${index}`, disabled })),
      ...uploadedDecks.map((item, index) => ({
        title: item.title, description: item.description,
        amount_5: item.tasks_5.length, amount_6: item.tasks_6.length,
        action: `uploaded:${index}`, deleteAction: `delete:${index}`, uploaded: true, disabled,
      })),
    ],
    catalogueError, uploadError, databaseWarning, loading, disabled,
  }), 'home');
}
async function openDeck(value) {
  deck = validateDeck(value);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(deck)));
  key = 'obinyaki:' + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  progress = { '5': [], '6': [] };
  storageWarning = '';
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    for (const type of ['5', '6']) {
      if (Array.isArray(saved?.[type])) progress[type] = [...new Set(saved[type].filter((index) => Number.isInteger(index) && index >= 0 && index < deck['tasks_' + type].length))];
    }
  } catch { storageWarning = 'Прогресс сохраняется только до закрытия страницы: хранилище браузера недоступно.'; }
  choose();
}
function choose() {
  const decks = ['5', '6'].map((type) => {
    const total = deck['tasks_' + type].length;
    const left = total - progress[type].length;
    return {
      type,
      label: type === '5' ? '1–5' : '6',
      description: type === '5' ? 'Пять способов объяснить' : 'Особое задание',
      remaining: left ? `Осталось ${left} из ${total}` : total ? 'Все карточки просмотрены' : 'В наборе нет карточек',
      disabled: left ? '' : 'disabled',
    };
  });
  screen(render('choose', { title: deck.title, decks, warning: storageWarning }), 'sets');
}
function diceIcon(value) {
  const dots = {
    1: [[12, 12]],
    2: [[7, 7], [17, 17]],
    3: [[7, 7], [12, 12], [17, 17]],
    4: [[7, 7], [17, 7], [7, 17], [17, 17]],
    5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]],
    6: [[7, 6], [17, 6], [7, 12], [17, 12], [7, 18], [17, 18]],
  };
  return render('dice', { value, dots: dots[value].map(([x, y]) => ({ x, y })) });
}
function draw(type) {
  const result = drawCard(deck['tasks_' + type], progress[type]);
  if (!result) return choose();
  progress[type] = result.used;
  try { localStorage.setItem(key, JSON.stringify(progress)); }
  catch { storageWarning = 'Не удалось сохранить прогресс. Карточки не повторяются до закрытия страницы.'; }
  const card = result.card;
  const title = type === '5'
    ? deck.topics.find((topic) => topic.id === Number(card.topic_id)).title
    : card.action;
  screen(render(`card-${type}`, {
    type, title,
    number: progress[type].length,
    total: deck['tasks_' + type].length,
    remaining: result.remaining,
    deckTitle: deck.title,
    warning: storageWarning,
    disabled: result.remaining ? '' : 'disabled',
    nextLabel: result.remaining ? 'Следующая карточка' : 'Карточки закончились',
    description: card.action_description,
    icon: diceIcon(6),
    tasks: type === '5'
      ? card.tasks.map((task, index) => ({ ...task, icon: diceIcon(index + 1) }))
      : card.tasks.map((text) => ({ text })),
  }));
}

app.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target || target.disabled || loading || resetDialog.open) return;
  event.preventDefault();
  const action = target.dataset.action;
  if (action === 'home') home();
  else if (action === 'sets') sets();
  else if (action === 'choose') choose();
  else if (action === 'reset') {
    if (await confirmAction('Начать набор заново?', 'Прогресс обеих колод сбросится. Все карточки снова будут доступны для игры.', 'Начать заново')) {
      progress = { '5': [], '6': [] };
      try { localStorage.removeItem(key); } catch { /* Session progress still resets. */ }
      choose();
    }
  } else if (action.startsWith('draw:')) draw(action.split(':')[1]);
  else if (action.startsWith('delete:')) {
    const index = Number(action.split(':')[1]);
    const item = uploadedDecks[index];
    if (!await confirmAction('Удалить колоду?', `«${item.title}» будет удалена из этого браузера. Исходный JSON-файл останется у вас.`, 'Удалить')) return;
    loading = true; uploadError = ''; sets();
    try { await deleteSavedDeck(deckId(item.title)); uploadedDecks.splice(index, 1); }
    catch { uploadError = 'Не удалось удалить колоду. Попробуйте ещё раз.'; }
    finally { loading = false; sets(); }
  }
  else if (action.startsWith('uploaded:')) {
    loading = true; uploadError = ''; sets();
    try { await openDeck(uploadedDecks[Number(action.split(':')[1])]); }
    catch (error) { uploadError = error.message; }
    finally { loading = false; if (uploadError) sets(); }
  }
  else if (action.startsWith('set:')) {
    loading = true; uploadError = ''; sets();
    try {
      const item = catalogue[Number(action.split(':')[1])];
      if (!/^[a-z0-9]+\.json$/.test(item.filename)) throw new Error('Некорректное имя файла набора.');
      const response = await fetch(new URL(`tasks/cards/${item.filename}`, base));
      if (!response.ok) throw new Error('Не удалось загрузить набор. Попробуйте ещё раз.');
      await openDeck(await response.json());
    } catch (error) { uploadError = error.message; sets(); }
    finally { loading = false; if (uploadError) sets(); }
  }
});
async function uploadDecks(files) {
  const selected = Array.from(files);
  if (!selected.length || loading) return;
  loading = true;
  uploadError = '';
  sets();
  const errors = [];
  const accepted = [];
  for (const file of selected) {
    try {
      if (!/\.json$/i.test(file.name)) throw new Error('Выберите JSON-файл колоды.');
      if (file.size > 5 * 1024 * 1024) throw new Error('Выберите JSON размером до 5 МБ.');
      const value = validateDeck(JSON.parse(await file.text()));
      const id = deckId(value.title);
      const existing = await getSavedDeck(id);
      if (existing && !await confirmAction('Перезаписать колоду?', `Колода «${value.title}» уже сохранена. Заменить её загруженной? Если содержимое изменилось, прогресс будет учитываться отдельно.`, 'Перезаписать')) continue;
      await saveDeck(value, Boolean(existing));
      const index = uploadedDecks.findIndex((item) => deckId(item.title) === id);
      if (index < 0) uploadedDecks.push(value);
      else uploadedDecks[index] = value;
      accepted.push(value);
    } catch (error) {
      errors.push(`${file.name}: ${error instanceof SyntaxError ? 'Файл не является корректным JSON.' : error.name === 'ConstraintError' ? 'Колода уже сохранена в другой вкладке. Загрузите файл ещё раз для перезаписи.' : error.name === 'QuotaExceededError' ? 'Недостаточно места в браузере для сохранения колоды.' : error.message}`);
    }
  }
  try {
    if (selected.length === 1 && accepted.length) await openDeck(accepted[0]);
  } catch (error) { errors.push(error.message); }
  finally {
    loading = false;
    uploadError = errors.join(' ');
    if (selected.length !== 1 || uploadError || !accepted.length) sets();
  }
}
app.addEventListener('change', async (event) => {
  if (event.target.id === 'upload') await uploadDecks(event.target.files);
});
function isFileDrag(event) {
  return Array.from(event.dataTransfer?.types || []).includes('Files');
}
window.addEventListener('dragenter', (event) => {
  if (!gameMode || !isFileDrag(event)) return;
  event.preventDefault();
  dragDepth++;
  if (!loading && !resetDialog.open) dropOverlay.hidden = false;
});
window.addEventListener('dragover', (event) => {
  if (!gameMode || !isFileDrag(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = loading || resetDialog.open ? 'none' : 'copy';
});
window.addEventListener('dragleave', (event) => {
  if (dragDepth > 0 && --dragDepth === 0) hideDropOverlay();
});
window.addEventListener('drop', async (event) => {
  if (!gameMode || !isFileDrag(event)) return;
  event.preventDefault();
  hideDropOverlay();
  if (loading) return;
  const files = Array.from(event.dataTransfer.files);
  if (resetDialog.open) return;
  await uploadDecks(files);
});
window.addEventListener('dragend', hideDropOverlay);
window.addEventListener('blur', hideDropOverlay);
home();
try {
  for (const record of await listSavedDecks()) {
    try { uploadedDecks.push(validateDeck(record.deck)); }
    catch { databaseWarning = 'Некоторые сохранённые колоды повреждены и не показаны.'; }
  }
} catch { databaseWarning = 'Хранилище колод недоступно. Встроенные наборы доступны, но сохранить загруженные колоды не получится.'; }
loading = false;
if (document.querySelector('#upload')) sets();
try {
  const response = await fetch(new URL('tasks/index.json', base));
  if (!response.ok) throw new Error();
  const value = await response.json();
  if (!Array.isArray(value) || !value.every((item) => item && typeof item.title === 'string' && typeof item.description === 'string' && typeof item.filename === 'string' && Number.isInteger(item.amount_5) && item.amount_5 >= 0 && Number.isInteger(item.amount_6) && item.amount_6 >= 0)) throw new Error();
  catalogue = value;
} catch { catalogueError = 'Не удалось получить список наборов. Можно загрузить свой JSON-файл.'; }
if (document.querySelector('#upload')) sets();

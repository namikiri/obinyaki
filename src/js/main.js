import { validateDeck, drawCard } from './cards.js';

const app = document.querySelector('#app');
const base = new URL('../../', import.meta.url);
const dropOverlay = document.querySelector('#drop-overlay');
const resetDialog = document.querySelector('#reset-dialog');
resetDialog.addEventListener('click', (event) => {
  if (event.target.closest('[data-reset-cancel]')) resetDialog.close();
  if (!event.target.closest('[data-reset-confirm]')) return;
  progress = { '5': [], '6': [] };
  try { localStorage.removeItem(key); } catch { /* Session progress still resets. */ }
  resetDialog.close();
  choose();
});
let gameMode = false, dragDepth = 0;
function hideDropOverlay() {
  dragDepth = 0;
  dropOverlay.hidden = true;
}
let deck, key, progress, catalogue = [], catalogueError = '', storageWarning = '', uploadError = '', loading = false;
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
    sets: catalogue.map((item, index) => ({ ...item, index, disabled })),
    catalogueError, uploadError, loading, disabled,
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
  if (!target || target.disabled) return;
  event.preventDefault();
  const action = target.dataset.action;
  if (action === 'home') home();
  else if (action === 'sets') sets();
  else if (action === 'choose') choose();
  else if (action === 'reset') {
    resetDialog.showModal();
  } else if (action.startsWith('draw:')) draw(action.split(':')[1]);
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
async function uploadDeck(file) {
  if (!file || loading) return;
  loading = true;
  uploadError = '';
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('Выберите JSON размером до 5 МБ.');
    await openDeck(JSON.parse(await file.text()));
  } catch (error) { uploadError = error instanceof SyntaxError ? 'Файл не является корректным JSON.' : error.message; }
  finally { loading = false; if (uploadError) sets(); }
}
app.addEventListener('change', async (event) => {
  if (event.target.id === 'upload') await uploadDeck(event.target.files[0]);
});
function isFileDrag(event) {
  return Array.from(event.dataTransfer?.types || []).includes('Files');
}
window.addEventListener('dragenter', (event) => {
  if (!gameMode || !isFileDrag(event)) return;
  event.preventDefault();
  dragDepth++;
  if (!loading) dropOverlay.hidden = false;
});
window.addEventListener('dragover', (event) => {
  if (!gameMode || !isFileDrag(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = loading ? 'none' : 'copy';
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
  if (files.length !== 1 || !/\.json$/i.test(files[0].name)) {
    uploadError = 'Перетащите один JSON-файл колоды.';
    sets();
    return;
  }
  await uploadDeck(files[0]);
});
window.addEventListener('dragend', hideDropOverlay);
window.addEventListener('blur', hideDropOverlay);
home();
try {
  const response = await fetch(new URL('tasks/index.json', base));
  if (!response.ok) throw new Error();
  const value = await response.json();
  if (!Array.isArray(value) || !value.every((item) => item && typeof item.title === 'string' && typeof item.description === 'string' && typeof item.filename === 'string' && Number.isInteger(item.amount_5) && item.amount_5 >= 0 && Number.isInteger(item.amount_6) && item.amount_6 >= 0)) throw new Error();
  catalogue = value;
} catch { catalogueError = 'Не удалось получить список наборов. Можно загрузить свой JSON-файл.'; }
if (document.querySelector('#upload')) sets();

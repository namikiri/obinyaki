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
const deckScreens = new Map();
let deckReference = '', backAction = '', booting = true, restoring = false, routeVersion = 0;
let pendingRoute = null;
function routeTrail(route) {
  const match = /^#deck\/(saved|builtin)\/([a-z0-9.]+)(?:\/(5|6)\/(\d+))?$/.exec(route);
  if (!match) return ['#decks'];
  const parent = `#deck/${match[1]}/${match[2]}`;
  return match[3] ? ['#decks', parent, route] : ['#decks', parent];
}
function writeRoute(route, replace = false) {
  const trail = routeTrail(route);
  history[replace ? 'replaceState' : 'pushState']({ obinyakiDepth: trail.length - 1, obinyakiTrail: trail }, '', route);
}
function updateRoute(route) {
  if (booting || restoring || location.hash === route) return;
  const trail = routeTrail(route);
  const current = history.state?.obinyakiTrail || [location.hash];
  const depth = current.length - 1;
  const shared = trail.findIndex((part, index) => part !== current[index]);
  if (trail.length < current.length && shared === -1) {
    history.go(trail.length - current.length);
  } else if (trail.length === current.length && trail.slice(0, -1).every((part, index) => part === current[index])) {
    // A different card occupies the same navigation level.
    writeRoute(route, true);
  } else if (current.every((part, index) => part === trail[index])) {
    for (const part of trail.slice(current.length)) writeRoute(part);
  } else if (depth > 0) {
    pendingRoute = route;
    history.go(-depth);
  } else {
    for (const part of trail.slice(1)) writeRoute(part);
  }
}
function initializeRoute() {
  const trail = routeTrail(location.hash);
  const current = history.state?.obinyakiTrail;
  if (current?.length === trail.length && current.every((part, index) => part === trail[index]) && location.hash === trail.at(-1)) return;
  writeRoute('#decks', true);
  for (const route of trail.slice(1)) writeRoute(route);
}

function screen(content, back, route) {
  if (route) updateRoute(route);
  backAction = back || '';
  app.innerHTML = render('header', { backDisabled: back ? '' : 'disabled' }) + content + render('footer');
  app.querySelector('h1')?.setAttribute('tabindex', '-1');
  app.querySelector('h1')?.focus();
}
function decks(navigate = true) {
  gameMode = true;
  const disabled = loading ? 'disabled' : '';
  screen(render('decks', {
    decks: [
      ...catalogue.map((item, index) => ({ ...item, action: `set:${index}`, builtin: true, disabled })),
      ...uploadedDecks.map((item, index) => ({
        title: item.title, description: item.description,
        amount_5: item.tasks_5.length, amount_6: item.tasks_6.length,
        action: `uploaded:${index}`, deleteAction: `delete:${index}`, uploaded: true, disabled,
      })),
    ],
    catalogueError, uploadError, databaseWarning, loading, disabled,
  }), '', navigate ? '#decks' : null);
}
async function openDeck(value, reference = `saved/${deckId(value.title)}`, expectedRoute = null) {
  const validated = validateDeck(value);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(validated)));
  if (expectedRoute !== null && expectedRoute !== routeVersion) return false;
  deck = validated;
  deckReference = reference;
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
  return true;
}
function choose() {
  gameMode = true;
  deckScreens.set(deckReference, { deck, key, progress, storageWarning });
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
  screen(render('choose', { title: deck.title, decks, warning: storageWarning }), 'decks', `#deck/${deckReference}`);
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
  deckScreens.set(deckReference, { deck, key, progress, storageWarning });
  showCard(type, result.index);
}
function showCard(type, index) {
  gameMode = true;
  const card = deck['tasks_' + type][index];
  const remaining = deck['tasks_' + type].length - progress[type].length;
  const title = type === '5'
    ? deck.topics.find((topic) => topic.id === Number(card.topic_id)).title
    : card.action;
  screen(render(`card-${type}`, {
    type, title,
    number: progress[type].length,
    total: deck['tasks_' + type].length,
    remaining,
    deckTitle: deck.title,
    warning: storageWarning,
    disabled: remaining ? '' : 'disabled',
    nextLabel: remaining ? 'Следующая карточка' : 'Карточки закончились',
    description: card.action_description,
    icon: diceIcon(6),
    tasks: type === '5'
      ? card.tasks.map((task, index) => ({ ...task, icon: diceIcon(index + 1) }))
      : card.tasks.map((text) => ({ text })),
  }), 'choose', `#deck/${deckReference}/${type}/${index}`);
}

app.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  event.preventDefault();
  if (target.disabled || loading || resetDialog.open) return;
  const action = target.dataset.action;
  if (action === 'back') {
    if (!backAction) return;
    if (history.state?.obinyakiDepth > 0) history.back();
    else if (backAction === 'choose') choose();
    else if (backAction === 'decks') decks();
    else decks();
  }
  else if (action === 'home') decks();
  else if (action === 'decks') decks();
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
    loading = true; uploadError = ''; decks();
    try { await deleteSavedDeck(deckId(item.title)); uploadedDecks.splice(index, 1); deckScreens.delete(`saved/${deckId(item.title)}`); }
    catch { uploadError = 'Не удалось удалить колоду. Попробуйте ещё раз.'; }
    finally { loading = false; decks(); }
  }
  else if (action.startsWith('uploaded:')) {
    loading = true; uploadError = ''; decks();
    try { await openDeck(uploadedDecks[Number(action.split(':')[1])]); }
    catch (error) { uploadError = error.message; }
    finally { loading = false; if (uploadError) decks(); }
  }
  else if (action.startsWith('set:')) {
    loading = true; uploadError = ''; decks();
    try {
      const item = catalogue[Number(action.split(':')[1])];
      if (!/^[a-z0-9]+\.json$/.test(item.filename)) throw new Error('Некорректное имя файла набора.');
      const response = await fetch(new URL(`tasks/cards/${item.filename}`, base));
      if (!response.ok) throw new Error('Не удалось загрузить набор. Попробуйте ещё раз.');
      await openDeck(await response.json(), `builtin/${item.filename.slice(0, -5)}`);
    } catch (error) { uploadError = error.message; decks(); }
    finally { loading = false; if (uploadError) decks(); }
  }
});
async function uploadDecks(files) {
  const selected = Array.from(files);
  if (!selected.length || loading) return;
  const uploadVersion = routeVersion;
  loading = true;
  uploadError = '';
  decks(false);
  const errors = [];
  const accepted = [];
  for (const file of selected) {
    try {
      if (!/\.json$/i.test(file.name)) throw new Error('Выберите JSON-файл колоды.');
      if (file.size > 5 * 1024 * 1024) throw new Error('Выберите JSON размером до 5 МБ.');
      const value = validateDeck(JSON.parse(await file.text()));
      if (uploadVersion !== routeVersion) return;
      const id = deckId(value.title);
      const existing = await getSavedDeck(id);
      if (existing && !await confirmAction('Перезаписать колоду?', `Колода «${value.title}» уже сохранена. Заменить её загруженной? Если содержимое изменилось, прогресс будет учитываться отдельно.`, 'Перезаписать')) continue;
      if (uploadVersion !== routeVersion) return;
      await saveDeck(value, Boolean(existing));
      deckScreens.delete(`saved/${id}`);
      const index = uploadedDecks.findIndex((item) => deckId(item.title) === id);
      if (index < 0) uploadedDecks.push(value);
      else uploadedDecks[index] = value;
      accepted.push(value);
    } catch (error) {
      errors.push(`${file.name}: ${error instanceof SyntaxError ? 'Файл не является корректным JSON.' : error.name === 'ConstraintError' ? 'Колода уже сохранена в другой вкладке. Загрузите файл ещё раз для перезаписи.' : error.name === 'QuotaExceededError' ? 'Недостаточно места в браузере для сохранения колоды.' : error.message}`);
    }
  }
  if (uploadVersion !== routeVersion) return;
  try {
    if (selected.length === 1 && accepted.length) await openDeck(accepted[0]);
  } catch (error) { errors.push(error.message); }
  finally {
    loading = false;
    uploadError = errors.join(' ');
    if (selected.length !== 1 || uploadError || !accepted.length) decks();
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
async function restoreRoute() {
  if (booting) return;
  const version = ++routeVersion;
  const route = location.hash;
  restoring = true;
  hideDropOverlay();
  if (resetDialog.open) resetDialog.close();
  try {
    if (route === '#home' || !route) { decks(); history.replaceState({ obinyakiDepth: 0 }, '', '#decks'); return; }
    if (route === '#decks') { decks(); return; }
    const match = /^#deck\/(saved|builtin)\/([a-z0-9.]+)(?:\/(5|6)\/(\d+))?$/.exec(route);
    if (!match) { decks(); history.replaceState({ obinyakiDepth: 0 }, '', '#decks'); return; }
    const reference = `${match[1]}/${match[2]}`;
    const cached = deckScreens.get(reference);
    if (cached) {
      ({ deck, key, progress, storageWarning } = cached);
      deckReference = reference;
      choose();
    } else {
      loading = true;
      let value;
      if (match[1] === 'saved') value = (await getSavedDeck(match[2]))?.deck;
      else {
        if (!/^[a-z0-9]+$/.test(match[2])) throw new Error();
        const response = await fetch(new URL(`tasks/cards/${match[2]}.json`, base));
        if (!response.ok) throw new Error();
        value = await response.json();
      }
      if (version !== routeVersion) return;
      if (!value || !await openDeck(value, reference, version)) throw new Error();
    }
    if (version !== routeVersion) return;
    const type = match[3], index = Number(match[4]);
    if (type && progress[type].includes(index) && deck[`tasks_${type}`][index]) showCard(type, index);
    else if (type) history.replaceState(history.state, '', `#deck/${reference}`);
  } catch {
    if (version !== routeVersion) return;
    uploadError = 'Не удалось открыть колоду из истории. Выберите набор заново.';
    decks();
    history.replaceState(history.state, '', '#decks');
  } finally {
    if (version === routeVersion) { loading = false; restoring = false; }
  }
}
window.addEventListener('popstate', () => {
  if (pendingRoute) {
    const route = pendingRoute;
    pendingRoute = null;
    updateRoute(route);
  }
  restoreRoute();
});
window.addEventListener('hashchange', () => {
  if (!restoring) restoreRoute();
});
decks();
try {
  for (const record of await listSavedDecks()) {
    try { uploadedDecks.push(validateDeck(record.deck)); }
    catch { databaseWarning = 'Некоторые сохранённые колоды повреждены и не показаны.'; }
  }
} catch { databaseWarning = 'Хранилище колод недоступно. Встроенные наборы доступны, но сохранить загруженные колоды не получится.'; }
if (document.querySelector('#upload')) decks();
try {
  const response = await fetch(new URL('tasks/index.json', base));
  if (!response.ok) throw new Error();
  const value = await response.json();
  if (!Array.isArray(value) || !value.every((item) => item && typeof item.title === 'string' && typeof item.description === 'string' && typeof item.filename === 'string' && Number.isInteger(item.amount_5) && item.amount_5 >= 0 && Number.isInteger(item.amount_6) && item.amount_6 >= 0)) throw new Error();
  catalogue = value;
} catch { catalogueError = 'Не удалось получить список наборов. Можно загрузить свой JSON-файл.'; }
if (document.querySelector('#upload')) decks();

loading = false;
booting = false;
initializeRoute();
await restoreRoute();

export function validateDeck(value) {
  const fail = (message) => { throw new Error(message); };
  const text = (value) => typeof value === 'string' && value.trim().length > 0;
  const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
  if (!object(value) || !text(value.title) || typeof value.description !== 'string') fail('Нужны название и описание набора.');
  if (!Array.isArray(value.topics) || !Array.isArray(value.tasks_5) || !Array.isArray(value.tasks_6)) fail('Нужны массивы topics, tasks_5 и tasks_6.');
  const topics = new Set();
  for (const topic of value.topics) {
    if (!object(topic) || !Number.isInteger(topic.id) || !text(topic.title) || topics.has(topic.id)) fail('У каждой темы должны быть уникальный числовой id и название.');
    topics.add(topic.id);
  }
  const taskValid = (task) => object(task) && text(task.action) && text(task.task);
  value.tasks_5.forEach((card, index) => {
    if (!object(card) || !topics.has(Number(card.topic_id)) || !Array.isArray(card.tasks) || card.tasks.length !== 5 || !card.tasks.every(taskValid)) fail(`Карточка 1–5 №${index + 1}: нужна существующая тема и ровно пять заданий с action и task.`);
  });
  value.tasks_6.forEach((card, index) => {
    if (!object(card) || !text(card.action) || !text(card.action_description)
      || !Array.isArray(card.tasks) || card.tasks.length < 1 || card.tasks.length > 6
      || !card.tasks.every(text)) fail(`Карточка 6 №${index + 1}: нужны action, action_description и tasks из 1–6 непустых строк.`);
    if (card.action.trim().toLocaleLowerCase('ru') === 'блиц' && card.tasks.length !== 6) fail(`Карточка 6 №${index + 1}: для блица нужны ровно шесть заданий.`);
  });
  if (!value.tasks_5.length && !value.tasks_6.length) fail('В наборе нет карточек.');
  return value;
}

export function drawCard(cards, used, random = Math.random) {
  const available = cards.map((_, index) => index).filter((index) => !used.includes(index));
  if (!available.length) return null;
  const index = available[Math.floor(random() * available.length)];
  return { index, card: cards[index], used: [...used, index], remaining: available.length - 1 };
}

// MD5 identifies exact UTF-8 titles; it is not used for security.
export function deckId(title) {
  const bytes = new TextEncoder().encode(title);
  const size = Math.ceil((bytes.length + 9) / 64) * 64;
  const buffer = new ArrayBuffer(size);
  const data = new Uint8Array(buffer);
  data.set(bytes);
  data[bytes.length] = 128;
  const view = new DataView(buffer);
  view.setUint32(size - 8, (bytes.length * 8) >>> 0, true);
  view.setUint32(size - 4, Math.floor(bytes.length / 0x20000000), true);
  const shifts = [[7, 12, 17, 22], [5, 9, 14, 20], [4, 11, 16, 23], [6, 10, 15, 21]];
  const state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let offset = 0; offset < size; offset += 64) {
    let [a, b, c, d] = state;
    for (let i = 0; i < 64; i++) {
      const round = Math.floor(i / 16);
      const f = round === 0 ? (b & c) | (~b & d)
        : round === 1 ? (d & b) | (~d & c)
          : round === 2 ? b ^ c ^ d : c ^ (b | ~d);
      const index = round === 0 ? i : round === 1 ? (5 * i + 1) % 16
        : round === 2 ? (3 * i + 5) % 16 : (7 * i) % 16;
      const sum = (a + f + Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) + view.getUint32(offset + index * 4, true)) | 0;
      const shift = shifts[round][i % 4];
      [a, b, c, d] = [d, (b + ((sum << shift) | (sum >>> (32 - shift)))) | 0, b, c];
    }
    [a, b, c, d].forEach((value, i) => { state[i] = (state[i] + value) | 0; });
  }
  return state.flatMap((word) => [0, 8, 16, 24].map((shift) => ((word >>> shift) & 255).toString(16).padStart(2, '0'))).join('');
}

function deckTransaction(mode, operation) {
  return new Promise((resolve, reject) => {
    let blocked = false;
    const request = indexedDB.open('obinyaki', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('decks', { keyPath: 'id' });
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Закройте другие вкладки приложения и попробуйте снова.'));
    };
    request.onsuccess = () => {
      const database = request.result;
      if (blocked) { database.close(); return; }
      database.onversionchange = () => database.close();
      try {
        const transaction = database.transaction('decks', mode);
        const result = operation(transaction.objectStore('decks'));
        transaction.oncomplete = () => { database.close(); resolve(result.result); };
        transaction.onabort = () => { database.close(); reject(transaction.error || new Error('Операция отменена.')); };
      } catch (error) { database.close(); reject(error); }
    };
  });
}
export function listSavedDecks() {
  return deckTransaction('readonly', (store) => store.getAll());
}
export function getSavedDeck(id) {
  return deckTransaction('readonly', (store) => store.get(id));
}
export function saveDeck(value, overwrite = false) {
  const record = { id: deckId(value.title), deck: value };
  return deckTransaction('readwrite', (store) => overwrite ? store.put(record) : store.add(record));
}
export function deleteSavedDeck(id) {
  return deckTransaction('readwrite', (store) => store.delete(id));
}

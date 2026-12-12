// Send cards straight into Anki through AnkiConnect (Anki add-on 2055492159, listening on
// 127.0.0.1:8765 while Anki is open). Unlike the text file, this carries each note's frame as a
// picture, and sending again updates the cards you already have: every card is tagged
// ocyt::id::<guid>, so it can be found again.
// Rows come from OneClickAnki.build: [guid, deck, front, back, tags] (+ .media).
globalThis.OneClickAnkiConnect ??= (() => {
  const URL = 'http://127.0.0.1:8765';
  const ID_TAG = 'ocyt::id::';

  // One AnkiConnect action. The body goes as text/plain, so the browser doesn't ask first.
  async function call(action, params = {}, { url = URL, signal } = {}) {
    let response;
    try {
      response = await fetch(url, { method: 'POST', body: JSON.stringify({ action, version: 6, params }), signal });
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      throw Object.assign(new Error('Anki isn’t answering. Open Anki with the AnkiConnect add-on installed.'), { code: 'offline' });
    }
    if (!response.ok) throw Object.assign(new Error(`AnkiConnect answered ${response.status}`), { code: 'http' });
    const data = await response.json();
    if (data.error) throw Object.assign(new Error(data.error), { code: 'anki' });
    return data.result;
  }

  // Asks Anki to let OneClickYT in (Anki shows a window the first time).
  async function connect(options) {
    const result = await call('requestPermission', {}, options);
    if (result?.permission !== 'granted') throw Object.assign(new Error('Anki said no — allow OneClickYT in the window Anki shows.'), { code: 'denied' });
    return { version: result.version };
  }

  // A note type with two fields: "Basic" when there is one, otherwise the first that fits.
  async function noteType(options) {
    const names = await call('modelNames', {}, options);
    const ordered = [...names].sort((a, b) => (b === 'Basic') - (a === 'Basic'));
    for (const name of ordered) {
      const fields = await call('modelFieldNames', { modelName: name }, options);
      if (fields.length >= 2) return { name, front: fields[0], back: fields[1] };
    }
    throw Object.assign(new Error('Anki has no note type with two fields.'), { code: 'anki' });
  }

  const tagsOf = (row) => [...String(row[4] || '').split(' ').filter(Boolean), `${ID_TAG}${row[0]}`];

  // Adds new cards and updates the ones sent before. onProgress(done, total).
  async function send(rows, { onProgress, ...options } = {}) {
    const result = { added: 0, updated: 0, failed: 0, pictures: 0 };
    if (!rows.length) return result;
    await connect(options);
    const type = await noteType(options);
    for (const deck of new Set(rows.map((row) => row[1]))) await call('createDeck', { deck }, options);

    // Pictures first, so the cards can show them; ones Anki already has aren't sent again.
    let have = new Set();
    try {
      have = new Set(await call('getMediaFilesNames', { pattern: 'oneclickyt-*' }, options));
    } catch { /* an older AnkiConnect: send them all */ }
    for (const row of rows) {
      for (const file of row.media || []) {
        if (!file.data || have.has(file.filename)) continue;
        await call('storeMediaFile', { filename: file.filename, data: file.data }, options);
        result.pictures += 1;
      }
    }

    // Which cards Anki already has, by their id tag.
    const known = new Map();
    const ids = await call('findNotes', { query: `"tag:${ID_TAG}*"` }, options);
    if (ids.length) {
      for (const info of await call('notesInfo', { notes: ids }, options)) {
        const tag = info.tags?.find((t) => t.toLowerCase().startsWith(ID_TAG));
        if (tag) known.set(tag.slice(ID_TAG.length).toLowerCase(), info);
      }
    }

    const fresh = [];
    let done = 0;
    for (const row of rows) {
      const fields = { [type.front]: row[2], [type.back]: row[3] };
      const existing = known.get(String(row[0]).toLowerCase());
      if (existing) {
        const same = existing.fields?.[type.front]?.value === row[2] && existing.fields?.[type.back]?.value === row[3];
        if (!same) {
          try {
            await call('updateNoteFields', { note: { id: existing.noteId, fields } }, options);
            result.updated += 1;
          } catch {
            result.failed += 1;
          }
        }
        onProgress?.(++done, rows.length);
      } else {
        fresh.push({ deckName: row[1], modelName: type.name, fields, tags: tagsOf(row), options: { allowDuplicate: true } });
      }
    }
    // New cards in batches of 50.
    for (let i = 0; i < fresh.length; i += 50) {
      const batch = fresh.slice(i, i + 50);
      const added = await call('addNotes', { notes: batch }, options);
      for (const id of added || []) {
        if (id) result.added += 1;
        else result.failed += 1;
      }
      done += batch.length;
      onProgress?.(done, rows.length);
    }
    return result;
  }

  return { call, connect, send, URL };
})();

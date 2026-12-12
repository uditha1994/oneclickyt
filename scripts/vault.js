// Obsidian vault: one Markdown page per video in a folder you pick (usually inside your vault),
// with clickable times, clips, bookmarks, the frame saved with each note, and a Words page.
// Used by the library, which keeps the folder up to date while it's open.
//
// Pages are rewritten from your notes, except for what you write below the line
//   %% OneClickYT updates everything above this line … %%
// which is kept. A page whose line was removed is left alone. Which page belongs to which video
// is kept in .oneclickyt.json in the folder (Obsidian hides dot files), so it travels with the vault.
globalThis.OneClickVault ??= (() => {
  const MARK = '%% OneClickYT updates everything above this line. Write your own notes below it — they stay. %%';
  const MARK_LINE = /^%% OneClickYT updates everything above this line.*%%[ \t]*$/m;
  const INDEX = '.oneclickyt.json';
  const FRAME_FILE = /^[\w-]{6,20}-[\w-]+\.jpg$/;

  // ---- Remembering the folder (IndexedDB keeps the handle; storage can't) ----
  const db = () => new Promise((resolve, reject) => {
    const request = indexedDB.open('oneclickyt-vault', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('kv');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  async function kv(mode, fn) {
    const conn = await db();
    try {
      return await new Promise((resolve, reject) => {
        const tx = conn.transaction('kv', mode);
        const request = fn(tx.objectStore('kv'));
        tx.oncomplete = () => resolve(request?.result);
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      conn.close();
    }
  }
  const getHandle = () => kv('readonly', (s) => s.get('root')).catch(() => null);
  const setHandle = (handle) => kv('readwrite', (s) => (handle ? s.put(handle, 'root') : s.delete('root')));

  const supported = () => typeof globalThis.showDirectoryPicker === 'function';

  // Pick the folder (needs a click). A handle can be passed instead (tests).
  async function connect(handle) {
    const root = handle || await globalThis.showDirectoryPicker({ id: 'oneclickyt-vault', mode: 'readwrite', startIn: 'documents' });
    await setHandle(root);
    return root;
  }
  const disconnect = () => setHandle(null);

  // { handle, name, permission: 'granted' | 'prompt' | 'denied' } or null when not connected.
  async function status() {
    const handle = await getHandle();
    if (!handle) return null;
    let permission = 'granted';
    try { permission = handle.queryPermission ? await handle.queryPermission({ mode: 'readwrite' }) : 'granted'; } catch { permission = 'prompt'; }
    return { handle, name: handle.name, permission };
  }
  // Chrome forgets the permission when the browser restarts; one click brings it back.
  async function allow() {
    const handle = await getHandle();
    if (!handle) return false;
    return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
  }

  // ---- Markdown ----
  const pad = (n) => String(n).padStart(2, '0');
  function time(seconds) {
    const s = Math.max(0, Math.floor(seconds || 0));
    const h = Math.floor(s / 3600);
    return h ? `${h}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`;
  }
  const short = (id, t) => `https://youtu.be/${id}${t ? `?t=${Math.floor(t)}` : ''}`;
  const yaml = (text) => `"${String(text || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"`;
  const indent = (text) => String(text || '').replace(/\n/g, '\n  ');
  const day = (ms) => new Date(ms || Date.now()).toLocaleDateString('en-CA');
  const frameName = (videoId, noteId) => `${videoId}-${noteId}.jpg`;

  // A file name Obsidian accepts and links to (no \ / : * ? " < > | # ^ [ ]).
  const safeName = (title) => String(title || 'Untitled video').replace(/[\\/:*?"<>|#^[\]]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Untitled video';

  // The generated part of a video's page. hasFrame(noteId) says whether its frame is in the folder.
  function videoPage(video, { hasFrame = () => false } = {}) {
    const items = [...video.items].sort((a, b) => a.t - b.t);
    const plain = items.filter((n) => !n.end && !n.bookmark);
    const clips = items.filter((n) => n.end);
    const marks = items.filter((n) => n.bookmark && !n.end);
    const frame = (n) => (hasFrame(n.id) ? [`  ![frame|240](frames/${frameName(video.id, n.id)})`] : []);
    const line = (n, prefix = '') => [`- [${time(n.t)}](${short(video.id, n.t)}) ${prefix}${indent(n.text)}`, ...frame(n)];
    return [
      '---',
      `title: ${yaml(video.title)}`,
      `channel: ${yaml(video.author)}`,
      `url: https://www.youtube.com/watch?v=${video.id}`,
      `video_id: ${video.id}`,
      `notes: ${items.length}`,
      `updated: ${day(video.updatedAt)}`,
      'tags: [youtube, oneclickyt]',
      '---',
      '',
      `# ${video.title || 'Untitled video'}`,
      '',
      `[▶ Watch on YouTube](${short(video.id)})${video.author ? ` · ${video.author}` : ''}`,
      '',
      ...(plain.length ? ['## Notes', '', ...plain.flatMap((n) => line(n)), ''] : []),
      ...(clips.length ? ['## Clips', '', ...clips.flatMap((n) => [
        `- [${time(n.t)}–${time(n.end)}](${short(video.id, n.t)}) ${indent(n.text)} · [play clip](https://www.youtube.com/embed/${video.id}?start=${Math.floor(n.t)}&end=${Math.ceil(n.end)}&autoplay=1)`,
        ...frame(n)
      ]), ''] : []),
      ...(marks.length ? ['## Bookmarks', '', ...marks.flatMap((n) => line(n, '★ ')), ''] : [])
    ].join('\n');
  }

  function wordsPage(words) {
    const list = [...words].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    return [
      '---', 'tags: [vocabulary, oneclickyt]', `words: ${list.length}`, '---', '',
      '# Words from YouTube', '',
      ...list.flatMap((w) => [
        `- **${w.word}**${w.meaning ? ` — ${w.meaning}` : ''}`,
        ...(w.sentence ? [`  > ${String(w.sentence).replace(/\n/g, ' ')}`] : []),
        ...(w.alt ? [`  > *${String(w.alt).replace(/\n/g, ' ')}*`] : []),
        `  [${w.title || 'Video'} · ${time(w.t)}](${short(w.videoId, w.t)})`
      ]),
      ''
    ].join('\n');
  }

  // New page text, keeping what's below the line in the old one. null: leave the file alone.
  function merge(generated, old) {
    if (old == null) return `${generated}\n${MARK}\n\n`;
    const match = old.match(MARK_LINE);
    if (!match) return null;
    return `${generated}\n${old.slice(match.index)}`;
  }
  // Whether a page has anything of yours below the line.
  const ownText = (old) => {
    const match = old?.match(MARK_LINE);
    return match ? old.slice(match.index + match[0].length).trim() : '';
  };

  // ---- Files ----
  async function readText(dir, name) {
    try { return await (await (await dir.getFileHandle(name)).getFile()).text(); } catch { return null; }
  }
  async function writeFile(dir, name, data) {
    const file = await dir.getFileHandle(name, { create: true });
    const out = await file.createWritable();
    await out.write(data);
    await out.close();
  }
  async function exists(dir, name) {
    try { await dir.getFileHandle(name); return true; } catch { return false; }
  }
  const toBlob = async (dataUrl) => (await fetch(dataUrl)).blob();

  // Bring the folder up to date. videos: [{ id, title, author, updatedAt, items }];
  // frames: { videoId: { noteId: dataUrl } }. Returns what happened.
  async function write({ videos, words = [], frames = {}, folder = 'YouTube', withFrames = true, withWords = true }) {
    const root = await getHandle();
    if (!root) throw new Error('not-connected');
    // "Sources/YouTube" makes both folders.
    let dir = root;
    for (const part of String(folder || '').split('/').map((x) => x.trim()).filter(Boolean)) {
      dir = await dir.getDirectoryHandle(part, { create: true });
    }
    const result = { pages: 0, written: 0, kept: 0, skipped: [], frames: 0, removed: 0 };
    const indexText = await readText(dir, INDEX);
    let index = {};
    try { index = JSON.parse(indexText || '{}'); } catch { /* damaged: start again */ }
    index.videos ||= {};

    // Frames first, so the pages can point at them.
    const wanted = new Set();
    let frameDir = null;
    if (withFrames) {
      for (const video of videos) {
        for (const note of video.items) {
          const src = frames[video.id]?.[note.id];
          if (!src) continue;
          frameDir ||= await dir.getDirectoryHandle('frames', { create: true });
          const name = frameName(video.id, note.id);
          if (await exists(frameDir, name)) {
            wanted.add(name);
            continue;
          }
          // One unreadable frame doesn't stop the rest; its note just goes without.
          try {
            await writeFile(frameDir, name, await toBlob(src));
            wanted.add(name);
            result.frames += 1;
          } catch { /* skipped */ }
        }
      }
    }

    // A page per video, under the name it got the first time.
    const taken = new Set(Object.values(index.videos));
    for (const video of videos) {
      let name = index.videos[video.id];
      if (!name) {
        name = `${safeName(video.title)}.md`;
        if (taken.has(name) || (await exists(dir, name) && !MARK_LINE.test((await readText(dir, name)) || ''))) {
          name = `${safeName(video.title)} (${video.id}).md`;
        }
        index.videos[video.id] = name;
        taken.add(name);
      }
      const old = await readText(dir, name);
      const next = merge(videoPage(video, { hasFrame: (id) => wanted.has(frameName(video.id, id)) }), old);
      result.pages += 1;
      if (next === null) result.skipped.push(name);
      else if (next === old) result.kept += 1;
      else {
        await writeFile(dir, name, next);
        result.written += 1;
      }
    }

    // Videos whose notes are all gone: their page goes too, unless you wrote in it.
    const live = new Set(videos.map((v) => v.id));
    for (const [id, name] of Object.entries(index.videos)) {
      if (live.has(id)) continue;
      const old = await readText(dir, name);
      if (old !== null && !ownText(old) && MARK_LINE.test(old)) {
        await dir.removeEntry(name);
        result.removed += 1;
      }
      delete index.videos[id];
    }
    // Frames of notes that were deleted.
    try {
      frameDir ||= await dir.getDirectoryHandle('frames');
      for await (const [name] of frameDir.entries()) {
        if (FRAME_FILE.test(name) && !wanted.has(name)) {
          await frameDir.removeEntry(name);
          result.removed += 1;
        }
      }
    } catch { /* no frames folder */ }

    if (withWords && words.length) {
      const old = await readText(dir, 'Words.md');
      const next = merge(wordsPage(words), old);
      if (next === null) result.skipped.push('Words.md');
      else if (next !== old) {
        await writeFile(dir, 'Words.md', next);
        result.written += 1;
      }
    }

    // Written only when it changed, so a vault synced elsewhere doesn't churn.
    const nextIndex = JSON.stringify({ videos: index.videos }, null, 2);
    if (nextIndex !== indexText) await writeFile(dir, INDEX, nextIndex);
    return result;
  }

  return { supported, connect, disconnect, status, allow, write, videoPage, wordsPage, merge, safeName, MARK };
})();

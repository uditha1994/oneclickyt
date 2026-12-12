// OneClickYT notes library: every video's notes on one page.
// Notes live in chrome.storage.local as `notes:<videoId>` →
// { title, author, updatedAt, items: [{ id, t, text, bookmark?, end? }] }.
// A note with an `end` is a clip: a saved range of the video.
// Opened outside the extension (as a plain file), it runs on sample data.

const $ = (selector) => document.querySelector(selector);

const el = {
  stats: $('#stats'),
  search: $('#search'),
  sort: $('#sort'),
  filters: [...document.querySelectorAll('[data-filter]')],
  sync: $('#sync'),
  syncLabel: $('#sync-label'),
  index: $('#index'),
  feed: $('#feed'),
  words: $('#words'),
  dropHint: $('#drop-hint'),
  empty: $('#empty'),
  emptyTitle: $('#empty-title'),
  emptyText: $('#empty-text'),
  bookmarkKeys: $('#bookmark-keys'),
  exportMd: $('#export-md'),
  backup: $('#backup'),
  restore: $('#restore'),
  restoreFile: $('#restore-file'),
  toast: $('#toast'),
  toastText: $('#toast-text'),
  toastAction: $('#toast-action'),
  reviewOpen: $('#review-open'),
  reviewCount: $('#review-count'),
  review: $('#review'),
  reviewClose: $('#review-close'),
  reviewProgress: $('#review-progress'),
  reviewBar: $('#review-bar'),
  reviewCard: $('#review-card'),
  reviewVideo: $('#review-video'),
  reviewThumb: $('#review-thumb'),
  reviewVideoTitle: $('#review-video-title'),
  reviewVideoChannel: $('#review-video-channel'),
  reviewTime: $('#review-time'),
  reviewFrame: $('#review-frame'),
  reviewText: $('#review-text'),
  reviewNext: $('#review-next'),
  reviewActions: $('#review-actions'),
  reviewDone: $('#review-done'),
  reviewDoneText: $('#review-done-text'),
  rhythm: $('#rhythm'),
  badgeToggle: $('#badge-toggle'),
  grades: [...document.querySelectorAll('[data-grade]')],
  clozeToggle: $('#cloze-toggle'),
  reviewReveal: $('#review-reveal'),
  ankiOpen: $('#anki-open'),
  anki: $('#anki'),
  ankiClose: $('#anki-close'),
  ankiParts: [...document.querySelectorAll('[data-anki]')],
  ankiScopeRow: $('#anki-scope-row'),
  ankiScope: $('#anki-scope'),
  ankiThumbs: $('#anki-thumbs'),
  ankiFrames: $('#anki-frames'),
  ankiSend: $('#anki-send'),
  ankiSendText: $('#anki-send-text'),
  ankiStatus: $('#anki-status'),
  ankiScopeText: $('#anki-scope-text'),
  ankiDeck: $('#anki-deck'),
  ankiDeckPreview: $('#anki-deck-preview'),
  ankiPreview: $('#anki-preview'),
  ankiDownload: $('#anki-download'),
  ankiDownloadText: $('#anki-download-text'),
  vaultOpen: $('#vault-open'),
  notionOpen: $('#notion-open'),
  notion: $('#notion'),
  notionClose: $('#notion-close'),
  notionOff: $('#notion-off'),
  notionOn: $('#notion-on'),
  notionToken: $('#notion-token'),
  notionLink: $('#notion-link'),
  notionError: $('#notion-error'),
  notionConnect: $('#notion-connect'),
  notionConnectText: $('#notion-connect-text'),
  notionWhere: $('#notion-where'),
  notionStatus: $('#notion-status'),
  notionView: $('#notion-view'),
  notionNow: $('#notion-now'),
  notionDisconnect: $('#notion-disconnect'),
  vault: $('#vault'),
  vaultClose: $('#vault-close'),
  vaultOff: $('#vault-off'),
  vaultOn: $('#vault-on'),
  vaultConnect: $('#vault-connect'),
  vaultUnsupported: $('#vault-unsupported'),
  vaultPath: $('#vault-path'),
  vaultStatus: $('#vault-status'),
  vaultFolder: $('#vault-folder'),
  vaultFrames: $('#vault-frames'),
  vaultWords: $('#vault-words'),
  vaultNow: $('#vault-now'),
  vaultAllow: $('#vault-allow'),
  vaultDisconnect: $('#vault-disconnect')
};

const NOTE_KEY = /^notes:([\w-]{6,20})$/;

// ---------------------------------------------------------------------------
// Storage (the extension's, or an in-memory sample outside it)
// ---------------------------------------------------------------------------
const store = globalThis.chrome?.storage?.local ? createExtensionStore() : createPreviewStore();

function createExtensionStore() {
  return {
    getAll: () => chrome.storage.local.get(null),
    get: (keys) => chrome.storage.local.get(keys),
    getReview: () => OneClickReview.load(),
    getBadge: async () => (await chrome.storage.sync.get({ reviewBadge: true })).reviewBadge,
    setBadge: (on) => chrome.storage.sync.set({ reviewBadge: on }),
    setRaw: (values) => chrome.storage.local.set(values),
    set: (values) => chrome.storage.local.set(values),
    remove: (keys) => chrome.storage.local.remove(keys),
    onChange: (listener) => chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && Object.keys(changes).some((key) => NOTE_KEY.test(key) || key.startsWith('frames:') || key === 'vocab' || key === 'speech')) listener();
    }),
    getSync: async () => {
      const [{ syncNotes = false }, { syncStatus = null }] = await Promise.all([
        chrome.storage.sync.get({ syncNotes: false }), chrome.storage.local.get('syncStatus')
      ]);
      return { on: syncNotes, status: syncStatus };
    },
    setSync: (on) => chrome.storage.sync.set({ syncNotes: on }),
    onSyncChange: (listener) => chrome.storage.onChanged.addListener((changes, area) => {
      if ((area === 'sync' && changes.syncNotes) || (area === 'local' && changes.syncStatus)) listener();
    }),
    commands: () => chrome.commands?.getAll?.() ?? Promise.resolve([]),
    version: chrome.runtime.getManifest().version
  };
}

function createPreviewStore() {
  const day = 86400000;
  const data = {
    'notes:prev1ew': {
      title: 'Designing calm interfaces — a deep dive into motion, rhythm and restraint', author: 'Studio Notes',
      updatedAt: Date.now() - 3 * day,
      items: [
        { id: 'a1', t: 74, text: 'Rhythm: use a 4px baseline and stick to it' },
        { id: 'a2', t: 251, text: 'Motion should explain state changes, never decorate' },
        { id: 'a3', t: 298, text: 'Restraint checklist:\n1. one accent colour\n2. one display size' },
        { id: 'a5', t: 330, end: 420, text: 'Motion demo — the panel slide' },
        { id: 'a4', t: 618, text: 'Bookmark · Motion with purpose', bookmark: true }
      ]
    },
    'notes:aircAruvnKk': {
      title: 'But what is a neural network? | Deep learning chapter 1', author: '3Blue1Brown',
      updatedAt: Date.now() - 2 * day,
      items: [
        { id: 'b1', t: 263, text: 'A neuron holds a number between 0 and 1 — its activation' },
        { id: 'b2', t: 512, text: '“Weights” are the dials; the bias shifts how easily a neuron lights up' },
        { id: 'b3', t: 845, text: 'Sigmoid squishes the weighted sum into 0–1; ReLU is used more today' },
        { id: 'b4', t: 1032, text: 'Bookmark · Counting weights and biases', bookmark: true }
      ]
    },
    reviewLog: (() => {
      const days = {};
      for (let n = 1; n < 120; n += 1) {
        // A steady habit with a few gaps, and a run of days up to yesterday.
        if (n > 6 && (n % 7 === 3 || n % 11 === 0)) continue;
        days[new Date(Date.now() - n * day).toLocaleDateString('en-CA')] = 3 + ((n * 7) % 17);
      }
      return { day: '', count: 0, days };
    })(),
    speech: { items: [
      { id: 'prev1ew-540', videoId: 'prev1ew', title: 'Designing calm interfaces', author: 'Studio Notes', t: 54, end: 58, text: 'When spacing is predictable, people stop noticing it.', lang: 'en', tries: 4, best: 64, last: 64, practicedAt: Date.now() - 3 * day, saved: true, savedAt: Date.now() - 3 * day },
      { id: 'prev1ew-1600', videoId: 'prev1ew', title: 'Designing calm interfaces', author: 'Studio Notes', t: 160, end: 165, text: 'Restraint is the hardest part. Pick one accent colour and defend it.', lang: 'en', tries: 2, best: 92, last: 92, practicedAt: Date.now() - day, saved: false }
    ] },
    vocab: { items: [
      { id: 'w1', word: 'restraint', sentence: 'Restraint is the hardest part. Pick one accent colour and defend it.', alt: 'සංයමය අමාරුම කොටසයි.', lang: 'en', videoId: 'prev1ew', title: 'Designing calm interfaces', t: 160, meaning: 'holding back; self-control', addedAt: Date.now() - 2 * day },
      { id: 'w2', word: 'predictable', sentence: 'When spacing is predictable, people stop noticing it.', alt: '', lang: 'en', videoId: 'prev1ew', title: 'Designing calm interfaces', t: 54, meaning: '', addedAt: Date.now() - 5 * day }
    ] },
    'notes:rfscVS0vtbw': {
      title: 'Learn Python - Full Course for Beginners', author: 'freeCodeCamp.org',
      updatedAt: Date.now() - 9 * day,
      items: [
        { id: 'c1', t: 1820, text: 'f-strings: f"{name} is {age}"' },
        { id: 'c2', t: 7344, text: 'Dictionaries map keys to values; .get() avoids KeyError' }
      ]
    }
  };
  // Sample frames: a gradient with the time on it.
  const frame = (t, from, to) => {
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 180;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 320, 180);
    gradient.addColorStop(0, from); gradient.addColorStop(1, to);
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 320, 180);
    ctx.fillStyle = '#fff'; ctx.font = '700 26px system-ui'; ctx.fillText(formatTime(t), 18, 160);
    return canvas.toDataURL('image/jpeg', 0.72);
  };
  data['frames:prev1ew'] = { a1: frame(74, '#1d2b53', '#7e2553'), a2: frame(251, '#065f46', '#1d4ed8'), a5: frame(330, '#7c2d12', '#e3262c') };
  data['frames:aircAruvnKk'] = { b2: frame(512, '#312e81', '#0ea5e9') };
  const listeners = [];
  const syncListeners = [];
  let badgeOn = true;
  let syncOn = false;
  const notify = () => listeners.forEach((listener) => listener());
  return {
    getAll: async () => structuredClone(data),
    getReview: async () => structuredClone(data),
    getBadge: async () => badgeOn,
    setBadge: async (on) => { badgeOn = on; },
    get: async (keys) => structuredClone(Object.fromEntries([].concat(keys).filter((key) => key in data).map((key) => [key, data[key]]))),
    setRaw: async (values) => { Object.assign(data, structuredClone(values)); },
    set: async (values) => { Object.assign(data, structuredClone(values)); notify(); },
    remove: async (keys) => { [].concat(keys).forEach((key) => delete data[key]); notify(); },
    onChange: (listener) => listeners.push(listener),
    getSync: async () => ({ on: syncOn, status: syncOn ? { state: 'ok', synced: 3, words: 2, reviews: 9, at: Date.now() } : null }),
    setSync: async (on) => { syncOn = on; syncListeners.forEach((listener) => listener()); },
    onSyncChange: (listener) => syncListeners.push(listener),
    commands: async () => [{ name: 'add-bookmark', shortcut: '⌥⇧B' }],
    version: '1.18.0'
  };
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let videos = []; // [{ id, key, title, author, updatedAt, items }]
let editing = null; // note id being edited; re-renders wait while it's open
let filter = 'all'; // all | bookmarks | clips | words
let vocab = []; // saved words: { id, word, sentence, alt, lang, videoId, title, t, meaning, addedAt }
let speechLines = []; // practised lines: { id, videoId, title, t, end, text, lang, tries, best, saved, ... }
let frames = {}; // { videoId: { noteId: dataUrl } } — the picture saved with each note
let refreshPending = false;

async function load() {
  const all = await store.getAll();
  vocab = all.vocab?.items || [];
  speechLines = Array.isArray(all.speech?.items) ? all.speech.items : [];
  frames = Object.fromEntries(Object.entries(all).filter(([key]) => key.startsWith('frames:')).map(([key, value]) => [key.slice(7), value || {}]));
  videos = Object.entries(all)
    .filter(([key, value]) => NOTE_KEY.test(key) && Array.isArray(value?.items) && value.items.length)
    .map(([key, value]) => ({
      id: key.match(NOTE_KEY)[1],
      key,
      title: value.title || 'Untitled video',
      author: value.author || '',
      updatedAt: value.updatedAt || 0,
      items: [...value.items].sort((a, b) => a.t - b.t)
    }));
  render();
  scheduleVault();
}

// Keep only known fields, so nothing unexpected is stored or restored.
function cleanNote({ id, t, text, bookmark, end }) {
  const note = { id, t, text };
  if (bookmark) note.bookmark = true;
  if (Number.isFinite(end) && end > t) note.end = end;
  return note;
}

const toStored = (video) => ({
  title: video.title, author: video.author, updatedAt: Date.now(),
  items: video.items.map(cleanNote)
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

const relativeTime = (() => {
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  const units = [['year', 31536e6], ['month', 2592e6], ['week', 6048e5], ['day', 864e5], ['hour', 36e5], ['minute', 6e4]];
  return (time) => {
    if (!time) return '';
    const diff = time - Date.now();
    for (const [unit, ms] of units) {
      if (Math.abs(diff) >= ms) return rtf.format(Math.round(diff / ms), unit);
    }
    return 'just now';
  };
})();

const timeLabel = (note) => (note.end ? `${formatTime(note.t)}–${formatTime(note.end)}` : formatTime(note.t));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const watchUrl = (id, t) => `https://www.youtube.com/watch?v=${id}${t ? `&t=${Math.floor(t)}s` : ''}`;
const shortUrl = (id, t) => `https://youtu.be/${id}${t ? `?t=${Math.floor(t)}` : ''}`;
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function highlight(node, text, pattern) {
  if (!pattern) {
    node.textContent = text;
    return;
  }
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const mark = document.createElement('mark');
    mark.textContent = match[0];
    parts.push(mark);
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  node.replaceChildren(...parts);
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

function button(label, iconName, { className = 'icon-btn', title } = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  if (iconName) btn.append(icon(iconName));
  if (className === 'icon-btn') btn.setAttribute('aria-label', label);
  else btn.append(label);
  if (title || className === 'icon-btn') btn.title = title || label;
  return btn;
}

let toastTimer;
function toast(message, { action, onAction } = {}) {
  el.toastText.textContent = message;
  el.toastAction.hidden = !action;
  el.toastAction.textContent = action || '';
  el.toastAction.onclick = action ? () => { onAction(); hideToast(); } : null;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 6000 : 2200);
}
const hideToast = () => el.toast.classList.remove('show');

function download(text, filename, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function visibleVideos() {
  const query = el.search.value.trim();
  const pattern = query ? new RegExp(escapeRegExp(query), 'i') : null;
  const kind = filter;
  const sorters = {
    recent: (a, b) => b.updatedAt - a.updatedAt,
    title: (a, b) => a.title.localeCompare(b.title),
    count: (a, b) => b.items.length - a.items.length
  };
  return videos
    .map((video) => {
      const metaMatch = !!pattern && (pattern.test(video.title) || pattern.test(video.author));
      const items = video.items.filter((note) =>
        (kind === 'all' || (kind === 'bookmarks' ? note.bookmark : !!note.end))
        && (!pattern || metaMatch || pattern.test(note.text)));
      return { video, items };
    })
    .filter(({ items }) => items.length)
    .sort((a, b) => sorters[el.sort.value](a.video, b.video));
}

function render() {
  if (editing) {
    refreshPending = true;
    return;
  }
  const wordsView = filter === 'words' || filter === 'lines';
  el.feed.hidden = wordsView;
  el.words.hidden = !wordsView;
  if (filter === 'lines') renderLines();
  else if (wordsView) renderWords();
  refreshPending = false;
  const query = el.search.value.trim();
  const pattern = query ? new RegExp(escapeRegExp(query), 'gi') : null;
  const shown = visibleVideos();
  const total = videos.reduce((sum, video) => sum + video.items.length, 0);
  const count = (test) => videos.reduce((sum, video) => sum + video.items.filter(test).length, 0);
  const bookmarks = count((n) => n.bookmark);
  const clips = count((n) => n.end);

  el.stats.textContent = total
    ? [plural(total, 'note'), plural(videos.length, 'video'), bookmarks && plural(bookmarks, 'bookmark'), clips && plural(clips, 'clip'), vocab.length && plural(vocab.length, 'word')]
      .filter(Boolean).join(' · ')
    : 'Nothing saved yet';
  document.body.classList.toggle('is-empty', !videos.length && !vocab.length && !speechLines.length);
  el.exportMd.disabled = el.backup.disabled = !videos.length;

  el.empty.hidden = shown.length > 0 || wordsView;
  if (!shown.length) {
    const filtered = videos.length > 0;
    el.emptyTitle.textContent = filtered ? 'Nothing matches' : 'No notes yet';
    el.emptyText.hidden = filtered;
  }

  el.feed.replaceChildren(...(wordsView ? [] : shown.map(({ video, items }) => renderCard(video, items, pattern))));
  if (wordsView) {
    el.index.replaceChildren();
    return;
  }
  el.index.replaceChildren(...shown.map(({ video, items }) => {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.href = `#v-${video.id}`;
    const title = document.createElement('span');
    title.textContent = video.title;
    const count = document.createElement('em');
    count.textContent = String(items.length);
    link.append(title, count);
    li.append(link);
    return li;
  }));
}

function renderCard(video, items, pattern) {
  const card = document.createElement('article');
  card.className = 'card';
  card.id = `v-${video.id}`;

  const head = document.createElement('header');
  head.className = 'card-head';
  const thumb = document.createElement('a');
  thumb.className = 'thumb';
  thumb.href = watchUrl(video.id);
  thumb.target = '_blank';
  thumb.rel = 'noopener';
  thumb.setAttribute('aria-label', `Open “${video.title}” on YouTube`);
  const img = document.createElement('img');
  img.loading = 'lazy';
  img.alt = '';
  img.src = `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`;
  img.addEventListener('error', () => img.remove());
  thumb.append(img);

  const meta = document.createElement('div');
  meta.className = 'card-meta';
  const h2 = document.createElement('h2');
  const titleLink = document.createElement('a');
  titleLink.href = watchUrl(video.id);
  titleLink.target = '_blank';
  titleLink.rel = 'noopener';
  highlight(titleLink, video.title, pattern);
  h2.append(titleLink);
  const sub = document.createElement('p');
  const author = document.createElement('span');
  highlight(author, video.author, pattern);
  sub.append(author, `${video.author ? ' · ' : ''}${plural(video.items.length, 'note')} · ${relativeTime(video.updatedAt)}`);
  meta.append(h2, sub);

  const actions = document.createElement('div');
  actions.className = 'card-actions';
  const copy = button('Copy as Markdown', 'copy');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(videoMarkdown(video));
      toast(`Copied notes for “${video.title}”`);
    } catch {
      toast('Clipboard blocked');
    }
  });
  const page = button('Download as a page (Obsidian / Notion)', 'download');
  page.addEventListener('click', () => {
    download(videoPage(video), `${(video.title || 'video').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80)}.md`, 'text/markdown');
    toast(`Saved “${video.title}” as a page`);
  });
  const pack = button('Share as a study pack (a file a friend can import)', 'pack');
  pack.addEventListener('click', () => {
    download(JSON.stringify(studyPack(video), null, 2), `${(video.title || 'video').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80)}.oneclickyt.json`, 'application/json');
    toast('Study pack saved — send the file to a friend');
  });
  const remove = button('Delete all notes for this video', 'trash', { title: 'Delete all notes for this video' });
  remove.addEventListener('click', () => deleteVideo(video));
  actions.append(copy, page, pack, remove);
  head.append(thumb, meta, actions);

  const list = document.createElement('ol');
  list.className = 'notes';
  for (const note of items) list.append(renderNote(video, note, pattern));

  card.append(head, list);
  if (items.length < video.items.length) {
    const more = document.createElement('p');
    more.className = 'card-more';
    more.textContent = `${plural(video.items.length - items.length, 'other note')} hidden by the filter`;
    card.append(more);
  }
  return card;
}

function renderNote(video, note, pattern) {
  const li = document.createElement('li');
  li.className = note.bookmark ? 'note bookmark' : note.end ? 'note clip' : 'note';

  const time = document.createElement('a');
  time.className = 'time';
  time.href = watchUrl(video.id, note.t);
  time.target = '_blank';
  time.rel = 'noopener';
  time.title = note.end ? 'Open the video at the start of this clip' : 'Open the video at this moment';
  if (note.bookmark) time.append(icon('star'));
  if (note.end) time.append(icon('loop'));
  time.append(timeLabel(note));

  const text = document.createElement('p');
  text.className = 'text';
  highlight(text, note.text, pattern);
  text.addEventListener('dblclick', () => startEdit(video, note, li, text));
  const frame = frames[video.id]?.[note.id];
  if (frame) {
    const link = document.createElement('a');
    link.className = 'note-frame';
    link.href = watchUrl(video.id, note.t);
    link.target = '_blank';
    link.rel = 'noopener';
    link.title = `The video at ${formatTime(note.t)}`;
    const img = document.createElement('img');
    img.src = frame;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    link.append(img);
    text.append(link);
  }

  const tools = document.createElement('div');
  tools.className = 'note-tools';
  if (note.end) {
    // YouTube's embed player starts and stops at exact seconds: the link plays just the clip.
    const share = button('Copy a link that plays only this clip', 'link');
    share.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(
          `https://www.youtube.com/embed/${video.id}?start=${Math.floor(note.t)}&end=${Math.ceil(note.end)}&autoplay=1`);
        toast(`Clip link copied · plays ${timeLabel(note)} only`);
      } catch {
        toast('Clipboard blocked');
      }
    });
    tools.append(share);
  }
  const edit = button('Edit note', 'pencil');
  edit.addEventListener('click', () => startEdit(video, note, li, text));
  const del = button('Delete note', 'x');
  del.addEventListener('click', () => deleteNote(video, note));
  tools.append(edit, del);

  li.append(time, text, tools);
  return li;
}

// ---------------------------------------------------------------------------
// Words: vocabulary saved from transcripts
// ---------------------------------------------------------------------------
function renderWords() {
  const query = el.search.value.trim();
  const pattern = query ? new RegExp(escapeRegExp(query), 'i') : null;
  const list = [...vocab]
    .filter((w) => !pattern || pattern.test(`${w.word} ${w.meaning} ${w.sentence} ${w.title}`))
    .sort((a, b) => b.addedAt - a.addedAt);
  if (!list.length) {
    const empty = document.createElement('p');
    empty.className = 'words-empty';
    empty.textContent = vocab.length ? 'No words match.' : 'No words yet. In a transcript, double-click a word (or select it in reading mode) and press Save word.';
    el.words.replaceChildren(empty);
    return;
  }
  el.words.replaceChildren(...list.map((w) => {
    const card = document.createElement('article');
    card.className = 'word-card';
    const head = document.createElement('div');
    const h3 = document.createElement('h3');
    h3.textContent = w.word;
    const meaning = document.createElement('input');
    meaning.value = w.meaning || '';
    meaning.placeholder = 'Add a meaning…';
    meaning.setAttribute('aria-label', `Meaning of ${w.word}`);
    meaning.addEventListener('change', () => updateWord(w.id, { meaning: meaning.value.trim().slice(0, 200) }));
    head.append(h3, meaning);

    const body = document.createElement('div');
    const sentence = document.createElement('p');
    sentence.className = 'word-sentence';
    highlight(sentence, w.sentence, new RegExp(escapeRegExp(w.word), 'gi'));
    body.append(sentence);
    if (w.alt) {
      const alt = document.createElement('p');
      alt.className = 'word-alt';
      alt.textContent = w.alt;
      body.append(alt);
    }
    const meta = document.createElement('p');
    meta.className = 'word-meta';
    const link = document.createElement('a');
    link.href = watchUrl(w.videoId, w.t);
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = `${formatTime(w.t)} · ${w.title || 'video'}`;
    meta.append(link);
    body.append(meta);

    const remove = button(`Delete the word ${w.word}`, 'x');
    remove.addEventListener('click', () => deleteWord(w));
    card.append(head, body, remove);
    return card;
  }));
}

async function saveVocab(next) {
  vocab = next;
  await store.setRaw({ vocab: { items: next } });
}

// editedAt tells sync which copy of a word is newer.
function updateWord(id, change) {
  saveVocab(vocab.map((w) => (w.id === id ? { ...w, ...change, editedAt: Date.now() } : w)));
  toast('Saved');
}

async function deleteWord(word) {
  const before = vocab;
  await saveVocab(vocab.filter((w) => w.id !== word.id));
  render();
  // Put back with a fresh edit time, so it also wins over the deletion on your other computers.
  const undo = () => saveVocab(before.map((w) => (w.id === word.id ? { ...w, editedAt: Date.now() } : w))).then(render);
  toast(`Deleted “${word.word}”`, { action: 'Undo', onAction: undo });
}

// ---------------------------------------------------------------------------
// Speaking: lines practised with the speaking check (popup), with their best score
// ---------------------------------------------------------------------------
const scoreLevel = (score) => (score == null ? 'none' : score >= 85 ? 'high' : score >= 60 ? 'mid' : 'low');

function renderLines() {
  const query = el.search.value.trim();
  const pattern = query ? new RegExp(escapeRegExp(query), 'i') : null;
  const list = speechLines
    .filter((x) => !pattern || pattern.test(`${x.text} ${x.title}`))
    .sort((a, b) => (b.saved - a.saved) || (b.practicedAt || 0) - (a.practicedAt || 0));
  if (!list.length) {
    const empty = document.createElement('p');
    empty.className = 'words-empty';
    empty.textContent = speechLines.length
      ? 'No lines match.'
      : 'No lines yet. In a transcript, press 🎤 on a line, turn on Check me, and say it in your turn.';
    el.words.replaceChildren(empty);
    return;
  }
  const intro = document.createElement('p');
  intro.className = 'lines-intro';
  const inReview = speechLines.filter((x) => x.saved).length;
  intro.textContent = `${plural(speechLines.length, 'line')} practised · ${inReview} in spaced review. Lines under 70 % go into review by themselves.`;
  el.words.replaceChildren(intro, ...list.map((line) => {
    const card = document.createElement('article');
    card.className = 'line-card';
    const score = document.createElement('b');
    score.className = 'line-score';
    score.dataset.level = scoreLevel(line.best);
    score.textContent = line.best != null ? `${line.best}%` : `${line.tries}×`;
    score.title = line.best != null ? `Best of ${plural(line.tries, 'try')}` : `${plural(line.tries, 'try')}, no word score (this browser has no speech service)`;
    const body = document.createElement('div');
    const text = document.createElement('p');
    text.className = 'line-text';
    highlight(text, line.text, pattern && new RegExp(escapeRegExp(query), 'gi'));
    const meta = document.createElement('p');
    meta.className = 'line-meta';
    const link = document.createElement('a');
    link.href = watchUrl(line.videoId, line.t);
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = `${formatTime(line.t)} · ${line.title || 'video'}`;
    const when = document.createElement('span');
    when.textContent = `${plural(line.tries, 'try')} · ${relativeTime(line.practicedAt)}`;
    meta.append(link, when);
    body.append(text, meta);

    const tools = document.createElement('div');
    tools.className = 'line-tools';
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'review-pill';
    pill.setAttribute('aria-pressed', String(!!line.saved));
    pill.append(icon('clock'), line.saved ? 'In review' : 'Review');
    pill.title = line.saved ? 'Comes back in spaced review — click to take it out' : 'Bring it back in spaced review';
    pill.addEventListener('click', () => updateLine(line.id, line.saved
      ? { saved: false, dismissed: true }
      : { saved: true, savedAt: Date.now(), dismissed: false }));
    const remove = button(`Forget the line at ${formatTime(line.t)}`, 'x');
    remove.addEventListener('click', () => deleteLine(line));
    tools.append(pill, remove);
    card.append(score, body, tools);
    return card;
  }));
}

async function saveLines(next) {
  speechLines = next;
  await store.setRaw({ speech: { items: next } });
}
async function updateLine(id, change) {
  await saveLines(speechLines.map((x) => (x.id === id ? { ...x, ...change } : x)));
  render();
}
async function deleteLine(line) {
  const before = speechLines;
  await saveLines(speechLines.filter((x) => x.id !== line.id));
  render();
  toast('Line forgotten', { action: 'Undo', onAction: () => saveLines(before).then(render) });
}

// ---------------------------------------------------------------------------
// Study packs: one video's notes, clips and words, to share
// ---------------------------------------------------------------------------
function studyPack(video) {
  return {
    app: 'OneClickYT', kind: 'study-pack', version: store.version, exportedAt: new Date().toISOString(),
    video: { id: video.id, title: video.title, author: video.author },
    notes: video.items.map(cleanNote), vocab: vocab.filter((w) => w.videoId === video.id)
  };
}

// ---------------------------------------------------------------------------
// Editing and deleting (with Undo)
// ---------------------------------------------------------------------------
function startEdit(video, note, li, textNode) {
  if (editing) return;
  editing = note.id;
  li.classList.add('editing');
  const area = document.createElement('textarea');
  area.value = note.text;
  area.rows = Math.min(8, Math.max(2, note.text.split('\n').length + 1));
  area.setAttribute('aria-label', `Edit note at ${timeLabel(note)}`);
  textNode.replaceWith(area);
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);

  let finished = false;
  const finish = async (save) => {
    if (finished) return;
    finished = true;
    editing = null;
    const next = area.value.trim();
    if (save && next && next !== note.text) {
      note.text = next;
      await store.set({ [video.key]: toStored(video) });
      toast('Note saved');
    }
    render();
  };
  area.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      finish(true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      finish(false);
    }
  });
  area.addEventListener('blur', () => finish(true));
}

async function deleteNote(video, note) {
  const before = video.items;
  video.items = before.filter((n) => n.id !== note.id);
  await (video.items.length ? store.set({ [video.key]: toStored(video) }) : store.remove(video.key));
  toast('Note deleted', {
    action: 'Undo',
    onAction: () => {
      video.items = before;
      store.set({ [video.key]: toStored(video) });
    }
  });
}

async function deleteVideo(video) {
  const snapshot = toStored(video);
  await store.remove(video.key);
  toast(`Deleted ${plural(video.items.length, 'note')} for “${video.title}”`, {
    action: 'Undo',
    onAction: () => store.set({ [video.key]: snapshot })
  });
}

// ---------------------------------------------------------------------------
// Export, backup, restore
// ---------------------------------------------------------------------------
function videoMarkdown(video) {
  return [
    `## ${video.title}`,
    '',
    `${video.author ? `${video.author} · ` : ''}${shortUrl(video.id)}`,
    '',
    ...video.items.map((n) =>
      `- [${timeLabel(n)}](${shortUrl(video.id, n.t)}) ${n.bookmark ? '★ ' : ''}${n.text.replace(/\n/g, '\n  ')}`),
    ''
  ].join('\n');
}

const today = () => new Date().toLocaleDateString('en-CA');

// One video as a standalone Markdown page with Obsidian properties (Notion ignores them).
function videoPage(video) {
  const quote = (text) => `"${String(text || '').replace(/"/g, '\\"')}"`;
  const plain = video.items.filter((n) => !n.end);
  const clips = video.items.filter((n) => n.end);
  return [
    '---', `title: ${quote(video.title)}`, `channel: ${quote(video.author)}`,
    `url: https://www.youtube.com/watch?v=${video.id}`, `saved: ${today()}`, 'tags: [youtube]', '---', '',
    `# ${video.title}`, '', `[▶ Watch on YouTube](${shortUrl(video.id)})${video.author ? ` · ${video.author}` : ''}`, '',
    ...(plain.length ? ['## Notes', '', ...plain.map((n) =>
      `- [${formatTime(n.t)}](${shortUrl(video.id, n.t)}) ${n.bookmark ? '★ ' : ''}${n.text.replace(/\n/g, '\n  ')}`), ''] : []),
    ...(clips.length ? ['## Clips', '', ...clips.map((n) =>
      `- [${timeLabel(n)}](${shortUrl(video.id, n.t)}) ${n.text} · [play clip](https://www.youtube.com/embed/${video.id}?start=${Math.floor(n.t)}&end=${Math.ceil(n.end)}&autoplay=1)`), ''] : [])
  ].join('\n');
}

function exportMarkdown() {
  const list = visibleVideos().map(({ video }) => video);
  const filtered = list.length < videos.length;
  const body = (filtered ? list : [...videos].sort((a, b) => b.updatedAt - a.updatedAt)).map(videoMarkdown).join('\n');
  download(`# YouTube notes\n\nExported from OneClickYT on ${today()}\n\n${body}`, `OneClickYT notes — ${today()}.md`, 'text/markdown');
  toast(filtered ? `Exported the ${plural(list.length, 'video')} shown` : `Exported ${plural(videos.length, 'video')}`);
}

function backup() {
  const notes = Object.fromEntries(videos.map((video) => [video.key, toStored(video)]));
  const payload = { app: 'OneClickYT', kind: 'notes-backup', version: store.version, exportedAt: new Date().toISOString(), notes };
  download(JSON.stringify(payload, null, 2), `OneClickYT notes backup — ${today()}.json`, 'application/json');
  toast('Backup saved to Downloads');
}

async function restore(file) {
  let payload;
  try {
    payload = JSON.parse(await file.text());
  } catch {
    toast('That file isn’t a OneClickYT backup');
    return;
  }
  // A study pack is one video's notes (and words) in the same shape as a backup entry.
  let incoming = payload?.kind === 'notes-backup' ? payload.notes : null;
  let incomingWords = [];
  if (payload?.kind === 'study-pack' && /^[\w-]{6,20}$/.test(payload.video?.id || '')) {
    incoming = { [`notes:${payload.video.id}`]: { title: payload.video.title, author: payload.video.author, items: payload.notes || [] } };
    incomingWords = Array.isArray(payload.vocab) ? payload.vocab : [];
  }
  if (!incoming || typeof incoming !== 'object') {
    toast('That file isn’t a OneClickYT backup or study pack');
    return;
  }
  // Words: add the ones not already saved.
  const knownWords = new Set(vocab.map((w) => w.id));
  const freshWords = incomingWords.filter((w) => w && typeof w.word === 'string' && typeof w.id === 'string' && !knownWords.has(w.id))
    .map(({ id, word, sentence, alt, lang, videoId, title, t, meaning }) => ({
      id, word: word.slice(0, 60), sentence: String(sentence || '').slice(0, 500), alt: String(alt || '').slice(0, 500), lang: String(lang || ''),
      videoId: String(videoId || ''), title: String(title || ''), t: Number(t) || 0, meaning: String(meaning || '').slice(0, 200), addedAt: Date.now()
    }));
  if (freshWords.length) await saveVocab([...vocab, ...freshWords]);
  const existing = new Map(videos.map((video) => [video.key, video]));
  const updates = {};
  let added = 0;
  for (const [key, value] of Object.entries(incoming)) {
    if (!NOTE_KEY.test(key) || !Array.isArray(value?.items)) continue;
    const current = existing.get(key);
    const known = new Set((current?.items || []).map((n) => n.id));
    const fresh = value.items.filter((n) =>
      n && typeof n.text === 'string' && Number.isFinite(n.t) && typeof n.id === 'string' && !known.has(n.id));
    if (!fresh.length) continue;
    added += fresh.length;
    updates[key] = {
      title: current?.title || String(value.title || 'Untitled video'),
      author: current?.author || String(value.author || ''),
      updatedAt: Date.now(),
      items: [...(current?.items || []), ...fresh.map(cleanNote)]
    };
  }
  if (!added && !freshWords.length) {
    toast('Nothing new — those notes are already here');
    return;
  }
  if (added) await store.set(updates);
  const parts = [added && plural(added, 'note'), freshWords.length && plural(freshWords.length, 'word')].filter(Boolean).join(' and ');
  toast(payload.kind === 'study-pack' ? `Imported ${parts} from “${payload.video.title || 'a video'}”` : `Restored ${parts}`);
  render();
}

// ---------------------------------------------------------------------------
// Anki: notes, clips and words as flashcards (scripts/anki.js builds the file)
// ---------------------------------------------------------------------------
const ANKI_PREFS = 'oneclickyt-anki';
function ankiPrefs() {
  const defaults = { deck: 'OneClickYT', words: true, notes: true, clips: true, bookmarks: false, thumbs: false, frames: true };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(ANKI_PREFS) || '{}') }; } catch { return defaults; }
}
function saveAnkiPrefs() {
  const prefs = { deck: el.ankiDeck.value.trim() || 'OneClickYT', thumbs: el.ankiThumbs.checked, frames: el.ankiFrames.checked };
  el.ankiParts.forEach((input) => { prefs[input.dataset.anki] = input.checked; });
  try { localStorage.setItem(ANKI_PREFS, JSON.stringify(prefs)); } catch { /* storage blocked */ }
}

// Everything, or only what the search and filter show.
function ankiSource() {
  const narrowed = !!el.search.value.trim() || filter !== 'all';
  el.ankiScopeRow.hidden = !narrowed;
  if (!narrowed || !el.ankiScope.checked) return { videos, words: vocab, scoped: false };
  const query = el.search.value.trim();
  const pattern = query ? new RegExp(escapeRegExp(query), 'i') : null;
  const words = filter === 'words' || !filter || filter === 'all'
    ? vocab.filter((w) => !pattern || pattern.test(`${w.word} ${w.meaning} ${w.sentence} ${w.title}`))
    : [];
  const shown = filter === 'words' ? [] : visibleVideos().map(({ video, items }) => ({ ...video, items }));
  return { videos: shown, words, scoped: true };
}

function renderAnki() {
  const source = ankiSource();
  const counts = OneClickAnki.count(source);
  const include = {};
  el.ankiParts.forEach((input) => {
    const n = counts[input.dataset.anki] || 0;
    $(`#anki-count-${input.dataset.anki}`).textContent = String(n);
    input.disabled = !n;
    include[input.dataset.anki] = input.checked && !!n;
  });
  if (source.scoped) {
    const query = el.search.value.trim();
    el.ankiScopeText.textContent = query ? `Only what matches “${query.slice(0, 30)}”` : `Only the ${filter} shown`;
  }
  const deck = OneClickAnki.deckName(el.ankiDeck.value);
  const subdecks = [include.words && 'Words', (include.notes || include.bookmarks) && 'Notes', include.clips && 'Clips'].filter(Boolean);
  el.ankiDeckPreview.textContent = subdecks.length ? subdecks.map((name) => `${deck}::${name}`).join(', ') : deck;
  const { cards, rows } = OneClickAnki.build({ ...source, include, deck, thumbs: el.ankiThumbs.checked, frames: el.ankiFrames.checked ? frames : null });
  const pictures = rows.filter((row) => row.media?.length).length;
  el.ankiDownload.disabled = !cards;
  el.ankiSend.disabled = !cards || ankiSending;
  el.ankiDownloadText.textContent = 'Download file';
  el.ankiSendText.textContent = cards ? `Send ${plural(cards, 'card')} to Anki${pictures ? ` · ${plural(pictures, 'frame')}` : ''}` : 'Nothing to export';
  // A look at the first card, rendered from the same HTML Anki will show.
  const first = rows.find((row) => row[1].endsWith('::Words')) || rows[0];
  if (!first) {
    el.ankiPreview.replaceChildren();
    return;
  }
  const face = (html, side) => {
    const div = document.createElement('div');
    div.className = `anki-face ${side}`;
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    // A frame is a file name in Anki; here it's shown from the saved picture.
    for (const img of doc.querySelectorAll('img')) {
      const file = first.media?.find((m) => m.filename === img.getAttribute('src'));
      if (file) img.src = `data:image/jpeg;base64,${file.data}`;
    }
    div.append(...[...doc.body.childNodes].map((node) => document.importNode(node, true)));
    return div;
  };
  el.ankiPreview.replaceChildren(face(first[2], 'front'), face(first[3], 'back'));
}

function openAnki() {
  const prefs = ankiPrefs();
  el.ankiDeck.value = prefs.deck;
  el.ankiParts.forEach((input) => { input.checked = !!prefs[input.dataset.anki]; });
  el.ankiThumbs.checked = !!prefs.thumbs;
  el.ankiFrames.checked = prefs.frames !== false;
  el.ankiStatus.hidden = true;
  el.ankiScope.checked = true;
  renderAnki();
  el.anki.showModal();
}

function downloadAnki() {
  const source = ankiSource();
  const include = Object.fromEntries(el.ankiParts.map((input) => [input.dataset.anki, input.checked && !input.disabled]));
  const deck = OneClickAnki.deckName(el.ankiDeck.value);
  const { text, cards } = OneClickAnki.build({ ...source, include, deck, thumbs: el.ankiThumbs.checked });
  if (!cards) return;
  saveAnkiPrefs();
  download(text, `OneClickYT for Anki — ${today()}.txt`, 'text/plain;charset=utf-8');
  el.anki.close();
  toast(`${plural(cards, 'card')} saved — in Anki, choose File → Import`);
}

// Straight into Anki through AnkiConnect (scripts/ankiconnect.js), frames included.
let ankiSending = false;
function ankiStatus(tone, ...parts) {
  el.ankiStatus.hidden = false;
  el.ankiStatus.dataset.tone = tone;
  el.ankiStatus.replaceChildren(...parts);
}
async function sendAnki() {
  if (ankiSending) return;
  const source = ankiSource();
  const include = Object.fromEntries(el.ankiParts.map((input) => [input.dataset.anki, input.checked && !input.disabled]));
  const deck = OneClickAnki.deckName(el.ankiDeck.value);
  const { rows, cards } = OneClickAnki.build({ ...source, include, deck, thumbs: el.ankiThumbs.checked, frames: el.ankiFrames.checked ? frames : null });
  if (!cards) return;
  saveAnkiPrefs();
  // Lets this page reach Anki on this computer (Chrome asks once).
  try { await globalThis.chrome?.permissions?.request({ origins: ['http://127.0.0.1:8765/*'] }); } catch { /* not needed in every browser */ }
  ankiSending = true;
  el.ankiSend.disabled = true;
  ankiStatus('', 'Connecting to Anki… If Anki asks whether to let OneClickYT in, choose Yes.');
  try {
    const result = await OneClickAnkiConnect.send(rows, {
      onProgress: (done, total) => ankiStatus('', `Sending… ${done} of ${total}`)
    });
    const parts = [result.added && `${plural(result.added, 'new card')}`, result.updated && `${plural(result.updated, 'card')} updated`,
      result.pictures && `${plural(result.pictures, 'frame')}`].filter(Boolean);
    ankiStatus(result.failed ? 'error' : 'ok', parts.length ? `Done: ${parts.join(', ')}.` : 'Anki already has all of these, unchanged.',
      result.failed ? ` ${plural(result.failed, 'card')} couldn’t be added.` : ` They’re in ${deck}.`);
    toast(parts.length ? `Sent to Anki · ${parts.join(', ')}` : 'Anki was already up to date');
  } catch (error) {
    if (error?.code === 'offline') {
      const link = document.createElement('a');
      link.href = 'https://ankiweb.net/shared/info/2055492159';
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'Get AnkiConnect';
      ankiStatus('error', 'Anki isn’t answering. Open Anki — and if you haven’t yet, add the AnkiConnect add-on (Tools → Add-ons → Get Add-ons, code 2055492159), then restart Anki. ', link);
    } else {
      ankiStatus('error', `Anki said: ${error?.message || 'something went wrong'}`);
    }
  } finally {
    ankiSending = false;
    el.ankiSend.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Spaced review: one note at a time; Again / Got it / Done with it
// ---------------------------------------------------------------------------
const reviewSession = { items: [], index: 0, done: 0, state: {}, log: null, cloze: null };

// Quiz me: blank out one key word (the longest uncommon one); see OneClickReview.clozeWord.
const clozeWord = (note) => OneClickReview.clozeWord(note);

function renderReviewText(note, reveal) {
  const word = el.clozeToggle.checked ? clozeWord(note) : null;
  reviewSession.cloze = word && !reveal ? word : null;
  el.reviewReveal.hidden = !word || reveal;
  el.reviewReveal.firstChild.textContent = 'Show the word ';
  if (!word) {
    el.reviewText.textContent = note.text;
    return;
  }
  const at = note.text.indexOf(word);
  const blank = document.createElement('span');
  blank.className = reveal ? 'cloze shown' : 'cloze';
  // Until revealed, keep the word's width but not its letters (so screen readers can't read it either).
  blank.textContent = reveal ? word : '\u2007'.repeat(Math.min(word.length, 16));
  if (!reveal) blank.setAttribute('aria-label', 'hidden word');
  el.reviewText.replaceChildren(note.text.slice(0, at), blank, note.text.slice(at + word.length));
}

async function refreshReviewButton() {
  const all = await store.getReview();
  const { items } = OneClickReview.dueItems(all);
  const { current, today: doneToday } = OneClickReview.streaks(OneClickReview.reviewDays(all));
  el.reviewOpen.hidden = items.length === 0 && !el.review.open;
  el.reviewCount.textContent = String(items.length);
  el.reviewOpen.title = `${items.length} note${items.length === 1 ? '' : 's'} to review today`
    + (current ? ` · ${current}-day streak${doneToday ? '' : ' — review today to keep it'}` : '');
}

async function openReview() {
  const all = await store.getReview();
  const due = OneClickReview.dueItems(all);
  Object.assign(reviewSession, { items: due.items, index: 0, done: 0, state: all.reviewState || {}, log: all.reviewLog || {} });
  if (!el.review.open) el.review.showModal();
  showReviewCard();
}

function showReviewCard() {
  const { items, index } = reviewSession;
  const item = items[index];
  const total = items.length;
  el.reviewProgress.textContent = total ? `${Math.min(index + 1, total)} / ${total}` : '';
  el.reviewBar.style.width = `${total ? (index / total) * 100 : 100}%`;
  el.reviewCard.hidden = !item;
  el.reviewActions.hidden = !item;
  el.reviewDone.hidden = !!item;
  stopSay({ release: item?.kind !== 'line' });
  el.grades.forEach((b) => b.classList.remove('suggested'));
  if (!item) {
    renderRhythm();
    el.reviewDoneText.textContent = reviewSession.done
      ? `You reviewed ${plural(reviewSession.done, 'card')}. The next ones come back over the coming days.`
      : 'Nothing to review right now. Notes come back a day after you write them, then less and less often.';
    refreshReviewButton();
    return;
  }
  if (item.kind === 'word') {
    showWordCard(item);
    return;
  }
  if (item.kind === 'line') {
    showLineCard(item);
    return;
  }
  el.reviewText.classList.remove('word', 'line');
  reviewSession.answer?.remove();
  const { videoId, video: record, note } = item;
  el.reviewVideo.href = watchUrl(videoId);
  el.reviewThumb.src = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
  el.reviewVideoTitle.textContent = record.title || 'Untitled video';
  el.reviewVideoChannel.textContent = record.author || '';
  el.reviewTime.href = watchUrl(videoId, note.t);
  el.reviewTime.replaceChildren(...(note.end ? [icon('loop')] : note.bookmark ? [icon('star')] : []), timeLabel(note));
  showReviewFrame(frames[videoId]?.[note.id]);
  renderReviewText(note, false);
  const days = OneClickReview.nextInterval(reviewSession.state[item.key]);
  el.reviewNext.textContent = `in ${plural(days, 'day')}`;
  el.grades.find((b) => b.dataset.grade === 'good')?.focus();
}

// The picture saved with a note, as a memory cue on its review card.
function showReviewFrame(src) {
  el.reviewFrame.hidden = !src;
  if (src) el.reviewFrame.src = src;
  else el.reviewFrame.removeAttribute('src');
}

// A line to say again: read it out loud, then open the moment to hear the speaker.
function showLineCard(item) {
  showReviewFrame(null);
  const { line } = item;
  el.reviewVideo.href = watchUrl(line.videoId);
  el.reviewThumb.src = `https://i.ytimg.com/vi/${line.videoId}/mqdefault.jpg`;
  el.reviewVideoTitle.textContent = line.title || 'Practised line';
  el.reviewVideoChannel.textContent = line.best != null ? `Say it out loud · your best so far ${line.best}%` : 'Say it out loud';
  el.reviewTime.href = watchUrl(line.videoId, line.t);
  el.reviewTime.replaceChildren(icon('mic'), `Hear it · ${formatTime(line.t)}`);
  el.reviewText.classList.remove('word');
  el.reviewText.classList.add('line');
  el.reviewText.textContent = line.text;
  reviewSession.answer?.remove();
  const box = sayBlock(item);
  el.reviewText.after(box);
  reviewSession.answer = box;
  reviewSession.cloze = null;
  el.reviewReveal.hidden = true;
  const days = OneClickReview.nextInterval(reviewSession.state[item.key]);
  el.reviewNext.textContent = `in ${plural(days, 'day')}`;
  el.grades.find((b) => b.dataset.grade === 'good')?.focus();
}

// A saved word: the word first; Space shows its meaning, sentence and translation.
function showWordCard(item, reveal = false) {
  const { word } = item;
  showReviewFrame(null);
  el.reviewVideo.href = watchUrl(word.videoId);
  el.reviewThumb.src = `https://i.ytimg.com/vi/${word.videoId}/mqdefault.jpg`;
  el.reviewVideoTitle.textContent = word.title || 'Saved word';
  el.reviewVideoChannel.textContent = 'Word from the transcript';
  el.reviewTime.href = watchUrl(word.videoId, word.t);
  el.reviewTime.replaceChildren(icon('word'), formatTime(word.t));
  el.reviewText.classList.remove('line');
  el.reviewText.classList.add('word');
  el.reviewText.textContent = word.word;
  reviewSession.answer?.remove();
  reviewSession.cloze = reveal ? null : 'word';
  el.reviewReveal.hidden = reveal;
  el.reviewReveal.firstChild.textContent = 'Show the meaning ';
  if (reveal) {
    const answer = document.createElement('div');
    answer.className = 'review-answer';
    const meaning = document.createElement('p');
    meaning.className = 'meaning';
    meaning.textContent = word.meaning || 'No meaning saved — add one in Words';
    const sentence = document.createElement('p');
    sentence.className = 'sentence';
    highlight(sentence, word.sentence, new RegExp(escapeRegExp(word.word), 'gi'));
    answer.append(meaning, sentence);
    if (word.alt) {
      const alt = document.createElement('p');
      alt.className = 'alt';
      alt.textContent = word.alt;
      answer.append(alt);
    }
    el.reviewText.after(answer);
    reviewSession.answer = answer;
  }
  const days = OneClickReview.nextInterval(reviewSession.state[item.key]);
  el.reviewNext.textContent = `in ${plural(days, 'day')}`;
  el.grades.find((b) => b.dataset.grade === 'good')?.focus();
}

async function gradeReview(gradeName) {
  const item = reviewSession.items[reviewSession.index];
  if (!item) return;
  // Start from the stored schedule: sync may have brought in gradings from another computer.
  const { reviewState: stored = {} } = await store.get('reviewState');
  reviewSession.state = { ...reviewSession.state, ...stored };
  reviewSession.state[item.key] = OneClickReview.grade(reviewSession.state[item.key], gradeName);
  const log = OneClickReview.logReview(reviewSession.log);
  reviewSession.log = log;
  reviewSession.done += 1;
  reviewSession.index += 1;
  await store.setRaw({ reviewState: reviewSession.state, reviewLog: log });
  showReviewCard();
}

// ---------------------------------------------------------------------------
// Say it: the speaking check on a line card (shared code in scripts/speak.js)
// ---------------------------------------------------------------------------
// Press Say it (or S), read the line; it stops by itself a moment after you finish. Words that
// landed turn green, missed ones red, and the grade that fits the score is suggested.
const say = { mic: null, attempt: null, url: '', box: null, noted: false, opening: false };
const fakeSpeech = !globalThis.chrome?.storage?.local; // the preview has no microphone

function sayBlock(item) {
  const box = document.createElement('div');
  box.className = 'say';
  box.dataset.state = 'idle';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn say-btn';
  const label = document.createElement('span');
  label.textContent = 'Say it';
  const key = document.createElement('kbd');
  key.textContent = 'S';
  btn.append(icon('mic'), label, key);
  btn.addEventListener('click', () => (say.attempt ? finishSay() : startSay(item)));
  const meter = document.createElement('div');
  meter.className = 'say-meter';
  meter.hidden = true;
  meter.append(...Array.from({ length: 14 }, () => document.createElement('i')));
  const result = document.createElement('div');
  result.className = 'say-result';
  result.hidden = true;
  const score = document.createElement('b');
  score.className = 'line-score';
  const words = document.createElement('span');
  const verdict = document.createElement('span');
  verdict.className = 'say-verdict';
  const pace = document.createElement('small');
  pace.className = 'say-pace';
  words.append(verdict, pace);
  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'btn ghost say-play';
  play.textContent = 'Play back';
  play.hidden = true;
  play.addEventListener('click', () => { if (say.url) new Audio(say.url).play().catch(() => {}); });
  result.append(score, words, play);
  const hint = document.createElement('p');
  hint.className = 'review-hint';
  hint.textContent = item.line.best != null
    ? 'Read it aloud at the speaker’s pace — it stops by itself when you finish.'
    : 'Read it aloud at the speaker’s pace. Open the moment first if you want to hear it again.';
  box.append(btn, meter, result, hint);
  Object.assign(box, { parts: { btn, label, meter, result, score, verdict, pace, play, hint } });
  say.box = box;
  return box;
}

async function startSay(item) {
  const box = say.box;
  if (!box || say.attempt) return;
  const { line } = item;
  const lang = line.lang || 'en';
  const { parts } = box;
  if (!fakeSpeech && !say.mic) {
    if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) {
      parts.hint.textContent = 'This browser can’t record here.';
      return;
    }
    if (say.opening) return;
    say.opening = true;
    parts.label.textContent = 'Starting…';
    try {
      say.mic = await OneClickSpeak.openMic();
    } catch (error) {
      parts.label.textContent = 'Say it';
      parts.hint.replaceChildren(error?.name === 'NotFoundError' ? 'No microphone found. ' : 'The microphone is blocked for OneClickYT. ');
      if (error?.name !== 'NotFoundError') {
        const link = document.createElement('a');
        link.href = 'mic.html';
        link.target = '_blank';
        link.textContent = 'Allow it once';
        parts.hint.append(link);
      }
      return;
    } finally {
      say.opening = false;
    }
    // The card may have changed while the microphone opened.
    if (say.box !== box) return;
  }
  // At 1× the speaker takes about this long (captions have no end times, so it's estimated).
  const speaker = Math.min(Math.max(0.8, (line.end ?? line.t + 8) - line.t), OneClickSpeak.estimateSeconds(line.text, lang));
  const attempt = { item, lang, speaker, levels: [], chunks: [], started: performance.now(), session: null, loudAt: 0, spokeAt: 0 };
  say.attempt = attempt;
  if (say.mic?.ctx.state === 'suspended') say.mic.ctx.resume().catch(() => {});
  if (say.mic) {
    try {
      attempt.recorder = new MediaRecorder(say.mic.stream);
      attempt.recorder.ondataavailable = (event) => { if (event.data.size) attempt.chunks.push(event.data); };
      attempt.stopped = new Promise((resolve) => { attempt.recorder.onstop = resolve; });
      attempt.recorder.start();
    } catch { attempt.recorder = null; }
    OneClickSpeak.recognise(lang).then((session) => {
      if (say.attempt === attempt) attempt.session = session;
      else try { session.recognition?.abort(); } catch { /* not started */ }
    });
  }
  box.dataset.state = 'rec';
  parts.label.textContent = 'Stop';
  parts.meter.hidden = false;
  parts.result.hidden = true;
  el.reviewText.textContent = line.text;
  el.grades.forEach((b) => b.classList.remove('suggested'));
  const bars = [...parts.meter.children];
  const limit = Math.min(30, attempt.speaker * 1.6 + 4) * 1000;
  let threshold = 0.012;
  attempt.meter = setInterval(() => {
    const t = performance.now() - attempt.started;
    const level = say.mic ? say.mic.level()
      : t > 500 && t < 500 + attempt.speaker * 1100 ? 0.05 + Math.random() * 0.08 : 0.003;
    attempt.levels.push([t, level]);
    // The room's own noise, re-estimated every half second.
    if (attempt.levels.length % 10 === 0) threshold = OneClickSpeak.noiseThreshold(attempt.levels);
    if (level > threshold) {
      attempt.spokeAt ||= t;
      attempt.loudAt = t;
    }
    const height = Math.min(1, level / 0.12);
    bars.forEach((bar, n) => {
      const shape = 0.45 + 0.55 * Math.sin(((n + 1) / (bars.length + 1)) * Math.PI);
      bar.style.height = `${4 + Math.round(20 * height * shape * (0.7 + Math.random() * 0.3))}px`;
    });
    // Stop a little after you finish speaking, or at the limit.
    const spokeEnough = attempt.spokeAt && attempt.loudAt - attempt.spokeAt > 400;
    if ((spokeEnough && t - attempt.loudAt > 1300) || t > limit) finishSay();
  }, 50);
}

async function finishSay() {
  const attempt = say.attempt;
  const box = say.box;
  if (!attempt || attempt.finishing || !box) return;
  attempt.finishing = true;
  clearInterval(attempt.meter);
  const { parts } = box;
  box.dataset.state = 'checking';
  parts.label.textContent = 'Checking…';
  parts.btn.disabled = true;
  parts.meter.hidden = true;
  try { if (attempt.recorder?.state === 'recording') attempt.recorder.stop(); } catch { /* already stopped */ }
  try { attempt.session?.recognition?.stop(); } catch { /* already stopped */ }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  await Promise.race([Promise.all([attempt.stopped, attempt.session?.ended].filter(Boolean)), wait(1500)]);
  if (say.attempt !== attempt) return;
  say.attempt = null;
  parts.btn.disabled = false;
  if (attempt.chunks.length) {
    if (say.url) URL.revokeObjectURL(say.url);
    say.url = URL.createObjectURL(new Blob(attempt.chunks, { type: attempt.recorder?.mimeType || 'audio/webm' }));
  }
  const { line } = attempt.item;
  let heard = attempt.session?.heard || '';
  let usable = attempt.session ? OneClickSpeak.wordsUsable(attempt.session) : false;
  if (fakeSpeech) {
    heard = line.text.split(/\s+/).filter((_, n) => n % 5 !== 3).join(' ');
    usable = true;
  }
  const spoke = OneClickSpeak.voicedSeconds(attempt.levels);
  const silent = spoke < 0.3 && !heard;
  const result = usable && !silent ? OneClickSpeak.score(line.text, heard, attempt.lang) : null;
  const score = result?.score ?? null;
  if (result) el.reviewText.replaceChildren(...OneClickSpeak.markedParts(line.text, attempt.lang, result.hit));
  box.dataset.state = 'done';
  parts.label.textContent = 'Say it again';
  parts.result.hidden = false;
  parts.score.textContent = silent ? '—' : score !== null ? `${score}%` : `${spoke.toFixed(1)}s`;
  parts.score.dataset.level = silent ? 'none' : OneClickSpeak.level(score);
  parts.verdict.textContent = silent ? 'Didn’t hear you — speak up, or check the microphone'
    : score === null ? 'Listen back and compare with the video' : OneClickSpeak.verdict(score);
  parts.pace.textContent = silent ? '' : `You ${spoke.toFixed(1)} s · speaker about ${attempt.speaker.toFixed(1)} s · ${OneClickSpeak.pace(spoke, attempt.speaker)}`;
  parts.play.hidden = !say.url || fakeSpeech;
  if (!usable && !silent && !say.noted) {
    say.noted = true;
    parts.hint.textContent = attempt.session?.error === 'language-not-supported'
      ? 'The word check doesn’t support this language here — your pace and recording still work.'
      : 'This browser has no speech service for a word check (Brave doesn’t), so you get your pace and a recording to compare.';
  }
  if (silent) return;
  // Suggest the grade that fits; the choice stays yours.
  if (score !== null) {
    const pick = el.grades.find((b) => b.dataset.grade === (score >= 60 ? 'good' : 'again'));
    pick?.classList.add('suggested');
    pick?.focus();
  }
  await recordSay(attempt.item, score);
}

// The try counts in the line's history (Speaking view), like a try in the popup.
async function recordSay(item, score) {
  const { speech } = await store.get('speech');
  const saved = speech?.items?.find((x) => x.id === item.line.id);
  if (!saved) return;
  saved.tries = (saved.tries || 0) + 1;
  saved.practicedAt = Date.now();
  if (score !== null) {
    saved.last = score;
    saved.best = Math.max(saved.best ?? 0, score);
  }
  item.line = { ...item.line, ...saved };
  await store.set({ speech });
}

function stopSay({ release = false } = {}) {
  const attempt = say.attempt;
  if (attempt) {
    clearInterval(attempt.meter);
    try { if (attempt.recorder?.state === 'recording') attempt.recorder.stop(); } catch { /* already stopped */ }
    try { attempt.session?.recognition?.abort(); } catch { /* already stopped */ }
    say.attempt = null;
  }
  say.box = null;
  if (release) {
    say.mic?.close();
    say.mic = null;
  }
}

// ---------------------------------------------------------------------------
// Review calendar: the last 20 weeks, a streak, and the toolbar count
// ---------------------------------------------------------------------------
const RHYTHM_WEEKS = 20;
const rhythmLevel = (n) => (!n ? 0 : n < 5 ? 1 : n < 10 ? 2 : n < 20 ? 3 : 4);

async function renderRhythm() {
  const all = await store.getReview();
  const days = OneClickReview.reviewDays(all);
  const { current, best, today: doneToday, total } = OneClickReview.streaks(days);
  const root = el.rhythm;
  root.hidden = total === 0;
  if (!total) return;
  // Columns are weeks (Sunday first), the last one ends with today.
  const now = new Date();
  const cells = [];
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - (RHYTHM_WEEKS - 1) * 7, 12);
  let shownTotal = 0;
  let shownDays = 0;
  for (let n = 0; n < RHYTHM_WEEKS * 7; n += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + n, 12);
    const cell = document.createElement('i');
    if (date > now) {
      cell.className = 'future';
    } else {
      const count = days[OneClickReview.dayOf(date)] || 0;
      shownTotal += count;
      shownDays += count ? 1 : 0;
      cell.dataset.l = String(rhythmLevel(count));
      cell.title = `${date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${count ? plural(count, 'review') : 'no reviews'}`;
    }
    cells.push(cell);
  }
  const grid = document.createElement('div');
  grid.className = 'rhythm-grid';
  grid.setAttribute('role', 'img');
  grid.setAttribute('aria-label', `Review calendar: ${plural(shownTotal, 'review')} on ${plural(shownDays, 'day')} in the last ${RHYTHM_WEEKS} weeks`);
  grid.append(...cells);
  const stat = (value, label) => {
    const box = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = value;
    const small = document.createElement('small');
    small.textContent = label;
    box.append(b, small);
    return box;
  };
  const stats = document.createElement('div');
  stats.className = 'rhythm-stats';
  stats.append(
    stat(String(current), 'day streak'),
    stat(String(best), 'best streak'),
    stat(String(total), total === 1 ? 'review' : 'reviews')
  );
  const note = document.createElement('p');
  note.className = 'rhythm-note';
  note.textContent = current
    ? doneToday ? `Come back tomorrow to make it ${current + 1}.` : `Review today to keep your ${current}-day streak.`
    : 'A few cards a day is enough to keep them.';
  root.replaceChildren(stats, grid, note);
}

async function bindBadgeToggle() {
  el.badgeToggle.checked = await store.getBadge();
  el.badgeToggle.addEventListener('change', async () => {
    await store.setBadge(el.badgeToggle.checked);
    toast(el.badgeToggle.checked ? 'The toolbar icon shows how many are due' : 'Toolbar count off');
  });
}

// ---------------------------------------------------------------------------
// Obsidian vault (scripts/vault.js): pages kept up to date while the library is open
// ---------------------------------------------------------------------------
const vaultState = { status: null, timer: null, running: false, again: false, last: null };
const VAULT_PREFS = 'oneclickyt-vault';
function vaultPrefs() {
  const base = { folder: 'YouTube', frames: true, words: true, last: null };
  try { return { ...base, ...JSON.parse(localStorage.getItem(VAULT_PREFS) || '{}') }; } catch { return base; }
}
function saveVaultPrefs(change) {
  try { localStorage.setItem(VAULT_PREFS, JSON.stringify({ ...vaultPrefs(), ...change })); } catch { /* storage blocked */ }
}
// The preview has no real folder: it writes to the browser's private file system instead.
const vaultPreview = !globalThis.chrome?.storage?.local;
const vaultSupported = () => vaultPreview ? !!navigator.storage?.getDirectory : OneClickVault.supported();

async function refreshVault() {
  vaultState.status = await OneClickVault.status().catch(() => null);
  renderVault();
}

function renderVault() {
  const { status } = vaultState;
  const prefs = vaultPrefs();
  const state = !status ? 'off' : status.permission === 'granted' ? 'on' : 'paused';
  el.vaultOpen.dataset.state = state;
  el.vaultOpen.title = state === 'off' ? 'Keep every video as a page in your Obsidian vault'
    : state === 'paused' ? `Obsidian: ${status.name} — click to allow access again` : `Obsidian: updating ${status.name}${prefs.folder ? `/${prefs.folder}` : ''}`;
  el.vaultOff.hidden = !!status;
  el.vaultOn.hidden = !status;
  el.vaultConnect.disabled = !vaultSupported();
  el.vaultUnsupported.hidden = vaultSupported();
  if (!status) return;
  el.vaultPath.textContent = `${status.name}${prefs.folder ? `/${prefs.folder}` : ''}`;
  el.vaultAllow.hidden = state !== 'paused';
  el.vaultNow.hidden = state === 'paused';
  const last = vaultState.last || prefs.last;
  el.vaultStatus.textContent = state === 'paused' ? 'Paused — Chrome asks once after a restart'
    : vaultState.running ? 'Updating…'
      : last?.error ? `Couldn’t write: ${last.error}`
        : last?.at ? `${plural(last.pages, 'page')}${last.frames ? ` · ${plural(last.frames, 'new frame')}` : ''}${last.skipped?.length ? ` · ${last.skipped.length} left alone (line removed)` : ''} · ${relativeTime(last.at)}`
          : 'Not updated yet';
}

function scheduleVault(delay = 1500) {
  if (vaultState.status?.permission !== 'granted') return;
  clearTimeout(vaultState.timer);
  vaultState.timer = setTimeout(() => writeVault({ quiet: true }), delay);
}

async function writeVault({ quiet = false } = {}) {
  if (vaultState.running) {
    vaultState.again = true;
    return;
  }
  const prefs = vaultPrefs();
  vaultState.running = true;
  renderVault();
  try {
    const result = await OneClickVault.write({
      videos, words: vocab, frames, folder: prefs.folder.trim(), withFrames: prefs.frames, withWords: prefs.words
    });
    vaultState.last = { at: Date.now(), ...result };
    saveVaultPrefs({ last: vaultState.last });
    if (!quiet) {
      toast(result.written || result.frames
        ? `Vault updated · ${plural(result.written, 'page')} written${result.frames ? `, ${plural(result.frames, 'frame')}` : ''}`
        : 'Vault already up to date');
    }
  } catch (error) {
    if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') {
      await refreshVault();
    } else {
      vaultState.last = { at: Date.now(), error: error?.message || 'unknown error' };
      if (!quiet) toast('Couldn’t write to the vault folder');
    }
  } finally {
    vaultState.running = false;
    renderVault();
    if (vaultState.again) {
      vaultState.again = false;
      scheduleVault(300);
    }
  }
}

async function connectVault() {
  try {
    await OneClickVault.connect(vaultPreview ? await navigator.storage.getDirectory() : undefined);
  } catch (error) {
    if (error?.name !== 'AbortError') toast('Couldn’t open that folder');
    return;
  }
  vaultState.last = null;
  saveVaultPrefs({ last: null });
  await refreshVault();
  await writeVault();
}

async function allowVault() {
  if (await OneClickVault.allow().catch(() => false)) {
    await refreshVault();
    await writeVault();
  } else {
    toast('Access not allowed — the vault stays paused');
  }
}

function bindVault() {
  const prefs = vaultPrefs();
  el.vaultFolder.value = prefs.folder;
  el.vaultFrames.checked = prefs.frames;
  el.vaultWords.checked = prefs.words;
  el.vaultOpen.addEventListener('click', async () => {
    // Paused after a restart: this click is enough to ask again.
    if (vaultState.status?.permission === 'prompt') return allowVault();
    renderVault();
    el.vault.showModal();
  });
  el.vaultClose.addEventListener('click', () => el.vault.close());
  el.vaultConnect.addEventListener('click', connectVault);
  el.vaultAllow.addEventListener('click', allowVault);
  el.vaultNow.addEventListener('click', () => writeVault());
  el.vaultDisconnect.addEventListener('click', async () => {
    await OneClickVault.disconnect();
    saveVaultPrefs({ last: null });
    vaultState.last = null;
    await refreshVault();
    toast('Disconnected — the pages stay in your vault');
  });
  el.vaultFolder.addEventListener('change', () => {
    saveVaultPrefs({ folder: el.vaultFolder.value.replace(/[\\:*?"<>|]+/g, ' ').replace(/^\/+|\/+$/g, '').trim() });
    el.vaultFolder.value = vaultPrefs().folder;
    renderVault();
    scheduleVault(200);
  });
  el.vaultFrames.addEventListener('change', () => { saveVaultPrefs({ frames: el.vaultFrames.checked }); scheduleVault(200); });
  el.vaultWords.addEventListener('change', () => { saveVaultPrefs({ words: el.vaultWords.checked }); scheduleVault(200); });
  refreshVault().then(() => {
    if (vaultState.status?.permission === 'prompt') {
      toast(`Obsidian vault paused — allow ${vaultState.status.name} again`, { action: 'Allow', onAction: allowVault });
    }
    scheduleVault(300);
  });
}

// ---------------------------------------------------------------------------
// Notion: the service worker keeps a database of video pages up to date (scripts/notion.js);
// this page connects it and shows how it's going. Config and status live in chrome.storage.local.
// ---------------------------------------------------------------------------
const NOTION_ORIGIN = 'https://api.notion.com/*';
const notionLocal = globalThis.chrome?.storage?.local;
// The preview has no worker or Notion: a stand-in that "connects" and "syncs".
const notionPreviewData = {};
const notionData = {
  get: async (keys) => (notionLocal ? notionLocal.get(keys) : Object.fromEntries(keys.map((k) => [k, notionPreviewData[k]]))),
  set: async (values) => {
    if (notionLocal) return notionLocal.set(values);
    Object.assign(notionPreviewData, values);
    refreshNotion();
  },
  remove: async (keys) => {
    if (notionLocal) return notionLocal.remove(keys);
    keys.forEach((k) => delete notionPreviewData[k]);
    refreshNotion();
  }
};
let notionView = { config: null, status: null, connecting: false };

async function refreshNotion() {
  const { notion, notionStatus } = await notionData.get(['notion', 'notionStatus']);
  notionView = { ...notionView, config: notion || null, status: notionStatus || null };
  renderNotion();
}

function renderNotion() {
  const { config, status } = notionView;
  const on = !!config?.token;
  const broken = status?.state === 'error' && ['token', 'permission'].includes(status.code);
  el.notionOpen.dataset.state = !on ? 'off' : status?.state === 'error' ? 'paused' : 'on';
  el.notionOpen.title = !on ? 'Keep every video as a page in Notion'
    : status?.state === 'error' ? `Notion: ${status.message}` : `Notion: keeping ${config.workspace || 'your workspace'} up to date`;
  el.notionOff.hidden = on && !broken;
  el.notionOn.hidden = !on || broken;
  el.notionConnect.disabled = notionView.connecting;
  el.notionConnectText.textContent = notionView.connecting ? 'Connecting…' : config?.databaseId ? 'Connect' : 'Connect and make the database';
  if (broken && !notionView.connecting) notionError(status.message);
  if (!on) return;
  el.notionWhere.textContent = `${config.workspace || 'Notion'} · YouTube notes`;
  el.notionView.href = config.url || 'https://www.notion.so';
  const pages = status?.pages ?? 0;
  el.notionStatus.textContent = !status ? 'Writing your pages…'
    : status.state === 'working' ? (status.total ? `Writing… ${status.done} of ${status.total}` : 'Checking for changes…')
      : status.state === 'error' ? status.message
        : `${plural(pages, 'page')} · ${relativeTime(status.at)}`;
  el.notionNow.disabled = status?.state === 'working';
}

function notionError(message) {
  el.notionError.hidden = !message;
  el.notionError.textContent = message || '';
}

async function connectNotion(event) {
  event.preventDefault();
  const token = el.notionToken.value.trim();
  const link = el.notionLink.value.trim();
  if (!token || !link) return;
  notionError('');
  // Lets OneClickYT reach api.notion.com (Chrome asks once).
  if (notionLocal && !(await chrome.permissions.request({ origins: [NOTION_ORIGIN] }).catch(() => false))) {
    notionError('OneClickYT needs permission to reach Notion to keep your pages there.');
    return;
  }
  notionView.connecting = true;
  renderNotion();
  try {
    const previous = notionView.config || {};
    const result = notionLocal
      ? await OneClickNotion.connect({ token, link, databaseId: previous.link === link ? previous.databaseId : null })
      : await new Promise((resolve) => setTimeout(() => resolve({ databaseId: 'preview-db', workspace: 'Preview workspace', url: 'https://www.notion.so' }), 700));
    // A different page means a new database: start the pages afresh.
    if (previous.databaseId && previous.databaseId !== result.databaseId) await notionData.remove(['notionState']);
    await notionData.remove(['notionStatus']);
    await notionData.set({ notion: { token, link, ...result } });
    el.notionToken.value = '';
    toast('Connected — writing your pages to Notion');
    if (!notionLocal) {
      // Preview: pretend the worker wrote every video.
      await notionData.set({ notionStatus: { state: 'working', done: 0, total: videos.length, at: Date.now() } });
      setTimeout(() => notionData.set({ notionStatus: { state: 'ok', pages: videos.length, at: Date.now() } }), 900);
    }
  } catch (error) {
    notionError(error?.message || 'Couldn’t connect to Notion');
  } finally {
    notionView.connecting = false;
    await refreshNotion();
  }
}

async function syncNotionNow() {
  if (!notionLocal) {
    await notionData.set({ notionStatus: { state: 'ok', pages: videos.length, at: Date.now() } });
    return;
  }
  el.notionNow.disabled = true;
  const status = await chrome.runtime.sendMessage({ type: 'notion:sync', all: true }).catch(() => null);
  if (status?.state === 'ok') toast('Notion is up to date');
}

async function disconnectNotion() {
  // The token goes; the database is remembered, so connecting the same page again reuses it.
  const { token, ...rest } = notionView.config || {};
  await notionData.set({ notion: rest });
  await notionData.remove(['notionStatus']);
  el.notionLink.value = rest.link || '';
  await refreshNotion();
  toast('Disconnected — your pages stay in Notion');
}

function bindNotion() {
  el.notionOpen.addEventListener('click', () => {
    el.notionLink.value ||= notionView.config?.link || '';
    renderNotion();
    el.notion.showModal();
  });
  el.notionClose.addEventListener('click', () => el.notion.close());
  el.notionOff.addEventListener('submit', connectNotion);
  el.notionNow.addEventListener('click', syncNotionNow);
  el.notionDisconnect.addEventListener('click', disconnectNotion);
  globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => {
    if (area === 'local' && (changes.notion || changes.notionStatus)) refreshNotion();
  });
  refreshNotion();
}

// ---------------------------------------------------------------------------
// Sync across computers (chrome.storage.sync, done by the service worker)
// ---------------------------------------------------------------------------
const SYNC_LABELS = {
  off: ['Sync off', 'Sync notes and saved words across computers signed in to this Chrome profile'],
  pending: ['Syncing…', 'Merging notes and words with your other computers'],
  ok: ['Synced', ''],
  partial: ['Synced · some too big', ''],
  full: ['Sync storage full', 'Chrome gives extensions about 100 KB of sync storage. Older notes and words stay on this computer.'],
  error: ['Sync paused', 'Chrome sync didn’t accept the last change. It will try again with your next edit.']
};

async function renderSync() {
  const { on, status } = await store.getSync();
  const state = on ? status?.state || 'pending' : 'off';
  const [label, defaultTitle] = SYNC_LABELS[state] || SYNC_LABELS.ok;
  el.sync.setAttribute('aria-pressed', String(on));
  el.sync.dataset.state = state;
  el.syncLabel.textContent = label;
  let title = defaultTitle;
  if (on && (state === 'ok' || state === 'partial')) {
    title = `${plural(status.synced || 0, 'video')} and ${plural(status.words || 0, 'word')} synced${status.at ? ` · ${relativeTime(status.at)}` : ''}`;
    if (status.tooBig?.length) {
      title += `\nToo many notes to sync (Chrome allows 8 KB per video): ${status.tooBig.slice(0, 5).join(', ')}`;
    }
    if (status.reviews) title += `\nReview progress for ${plural(status.reviews, 'card')}`;
    if (status.wordsLocal) title += `\n${plural(status.wordsLocal, 'older word')} stay on this computer (sync storage is small)`;
    title += '\nClick to stop syncing. Notes and words stay on this computer.';
  }
  el.sync.title = title;
  el.sync.setAttribute('aria-label', `${label}. ${title}`);
}

async function toggleSync() {
  const { on } = await store.getSync();
  await store.setSync(!on);
  toast(on
    ? 'Sync off — your notes and words stay on this computer'
    : 'Notes and saved words now sync to your other computers signed in to Chrome');
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
(function init() {
  try {
    const theme = localStorage.getItem('oneclickyt-theme');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  } catch { /* storage blocked */ }

  let searchTimer;
  el.search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(render, 120);
  });
  el.search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && el.search.value) {
      el.search.value = '';
      render();
    }
  });
  el.sort.addEventListener('change', render);
  el.filters.forEach((btn) => btn.addEventListener('click', () => {
    filter = btn.dataset.filter;
    el.filters.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    render();
  }));
  el.sync.addEventListener('click', toggleSync);
  el.reviewOpen.addEventListener('click', openReview);
  el.reviewClose.addEventListener('click', () => el.review.close());
  el.review.addEventListener('close', () => {
    stopSay({ release: true });
    if (location.hash === '#review') history.replaceState(null, '', location.pathname);
    refreshReviewButton();
  });
  el.grades.forEach((btn) => btn.addEventListener('click', () => gradeReview(btn.dataset.grade)));
  const reveal = () => {
    const item = reviewSession.items[reviewSession.index];
    if (item?.kind === 'word') showWordCard(item, true);
    else if (item) renderReviewText(item.note, true);
  };
  el.reviewReveal.addEventListener('click', reveal);
  try { el.clozeToggle.checked = localStorage.getItem('oneclickyt-cloze') !== 'off'; } catch { /* storage blocked */ }
  el.clozeToggle.addEventListener('change', () => {
    try { localStorage.setItem('oneclickyt-cloze', el.clozeToggle.checked ? 'on' : 'off'); } catch { /* storage blocked */ }
    const item = reviewSession.items[reviewSession.index];
    if (item?.note) renderReviewText(item.note, false);
  });
  el.review.addEventListener('keydown', (event) => {
    if (event.key === ' ' && reviewSession.cloze && !(event.target instanceof HTMLInputElement)) {
      event.preventDefault();
      reveal();
      return;
    }
    if ((event.key === 's' || event.key === 'S') && !event.metaKey && !event.ctrlKey && !event.altKey && say.box) {
      event.preventDefault();
      say.box.parts.btn.click();
      return;
    }
    const grade = { 1: 'again', 2: 'good', 3: 'retire' }[event.key];
    if (grade && !el.reviewActions.hidden) {
      event.preventDefault();
      gradeReview(grade);
    }
  });
  refreshReviewButton().then(() => { if (location.hash === '#review') openReview(); });
  bindBadgeToggle();
  bindVault();
  bindNotion();
  store.onSyncChange(renderSync);
  renderSync();
  el.exportMd.addEventListener('click', exportMarkdown);
  el.ankiOpen.addEventListener('click', openAnki);
  el.ankiClose.addEventListener('click', () => el.anki.close());
  el.ankiDownload.addEventListener('click', downloadAnki);
  el.ankiSend.addEventListener('click', sendAnki);
  el.anki.addEventListener('input', (event) => {
    if (event.target === el.ankiDeck || event.target.matches('[data-anki], #anki-scope, #anki-thumbs, #anki-frames')) renderAnki();
  });
  el.ankiDeck.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') downloadAnki();
  });
  el.backup.addEventListener('click', backup);
  el.restore.addEventListener('click', () => el.restoreFile.click());
  el.restoreFile.addEventListener('change', async () => {
    for (const file of el.restoreFile.files) await restore(file);
    el.restoreFile.value = '';
  });
  // Drop a study pack or backup anywhere on the page.
  let dragDepth = 0;
  const hasFiles = (event) => [...(event.dataTransfer?.types || [])].includes('Files');
  document.addEventListener('dragenter', (event) => {
    if (!hasFiles(event)) return;
    dragDepth += 1;
    el.dropHint.hidden = false;
  });
  document.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) el.dropHint.hidden = true;
  });
  document.addEventListener('dragover', (event) => { if (hasFiles(event)) event.preventDefault(); });
  document.addEventListener('drop', async (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    el.dropHint.hidden = true;
    for (const file of event.dataTransfer.files) {
      if (/\.json$/i.test(file.name) || file.type === 'application/json') await restore(file);
    }
  });

  document.addEventListener('keydown', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (event.key === '/' && !target?.matches('input, textarea, select')) {
      event.preventDefault();
      el.search.focus();
    }
  });
  // Pick up changes from the popup or the bookmark shortcut while this page is open.
  store.onChange(() => load());
  el.feed.addEventListener('focusout', () => {
    if (refreshPending && !editing) setTimeout(render, 0);
  });

  store.commands().then((commands) => {
    const bookmark = commands.find((c) => c.name === 'add-bookmark');
    if (bookmark?.shortcut) el.bookmarkKeys.textContent = bookmark.shortcut;
  }).catch(() => {});

  load();
})();

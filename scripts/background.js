// Service worker: context menus, SponsorBlock lookups, global keyboard shortcuts routed to
// the YouTube tab you used last, notes sync, and the count of reviews due on the toolbar icon.
importScripts('review.js', 'notion.js');

// ---- Context menu -------------------------------------------------------------
// Menus persist across worker restarts, so create them only on install/update.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'oneclickyt-pip',
      title: 'OneClickYT: Toggle Picture-in-Picture',
      contexts: ['page', 'video'],
      documentUrlPatterns: ['*://*.youtube.com/*']
    });
    chrome.contextMenus.create({
      id: 'oneclickyt-library',
      title: 'Notes library',
      contexts: ['action']
    });
    chrome.contextMenus.create({
      id: 'oneclickyt-shortcuts',
      title: 'Keyboard shortcuts…',
      contexts: ['action']
    });
  });
});

const openLibrary = () => chrome.tabs.create({ url: chrome.runtime.getURL('library.html') });

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'oneclickyt-library') return openLibrary();
  if (info.menuItemId === 'oneclickyt-shortcuts') return chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  if (info.menuItemId !== 'oneclickyt-pip' || !tab?.id) return;
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: async () => {
      const video = document.querySelector('#movie_player video') || document.querySelector('video');
      if (!video) return;
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    }
  });
});

// ---- SponsorBlock ----------------------------------------------------------------
// Uses the hash-prefix endpoint: only the first 4 hex characters of the video
// ID's SHA-256 leave the browser, and the matching video is picked locally.
// Requires the optional host permission, which the popup requests when the
// user turns the feature on.
const SPONSORBLOCK_ORIGIN = 'https://sponsor.ajay.app/*';
const segmentCache = new Map(); // `${videoId}|${categories}` -> { at, result }
const CACHE_MS = 30 * 60 * 1000;

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function getSegments(videoId, categories) {
  if (!/^[\w-]{6,20}$/.test(videoId || '') || !categories?.length) return { ok: true, segments: [] };
  if (!(await chrome.permissions.contains({ origins: [SPONSORBLOCK_ORIGIN] }))) {
    return { ok: false, reason: 'permission' };
  }

  const key = `${videoId}|${[...categories].sort().join(',')}`;
  const cached = segmentCache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.result;

  const prefix = (await sha256Hex(videoId)).slice(0, 4);
  const url = new URL(`https://sponsor.ajay.app/api/skipSegments/${prefix}`);
  url.searchParams.set('categories', JSON.stringify(categories));
  url.searchParams.set('actionTypes', JSON.stringify(['skip']));

  const response = await fetch(url);
  let result;
  if (response.status === 404) {
    result = { ok: true, segments: [] };
  } else if (!response.ok) {
    return { ok: false, reason: `http-${response.status}` };
  } else {
    const videos = await response.json();
    const match = Array.isArray(videos) ? videos.find((v) => v.videoID === videoId) : null;
    const segments = (match?.segments || [])
      .filter((s) => Array.isArray(s.segment) && s.segment[1] > s.segment[0])
      .map((s) => ({ start: s.segment[0], end: s.segment[1], category: s.category, uuid: s.UUID }))
      .sort((a, b) => a.start - b.start);
    result = { ok: true, segments };
  }

  segmentCache.set(key, { at: Date.now(), result });
  if (segmentCache.size > 100) segmentCache.delete(segmentCache.keys().next().value);
  return result;
}

// ---- Global shortcuts -----------------------------------------------------------
// Content scripts report when their tab plays, so a shortcut pressed while
// you're in another tab (writing notes, say) still reaches the video.
const TABS_KEY = 'ytTabs'; // tabId -> last time it played or was shown

async function markTabActive(tabId) {
  const { [TABS_KEY]: tabs = {} } = await chrome.storage.session.get(TABS_KEY);
  tabs[tabId] = Date.now();
  await chrome.storage.session.set({ [TABS_KEY]: tabs });
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { [TABS_KEY]: tabs = {} } = await chrome.storage.session.get(TABS_KEY);
  if (!(tabId in tabs)) return;
  delete tabs[tabId];
  await chrome.storage.session.set({ [TABS_KEY]: tabs });
});

let badgeTimer = null;
function flashBadge(text, color = '#e3262c') {
  clearTimeout(badgeTimer);
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeTextColor?.({ color: '#ffffff' });
  chrome.action.setBadgeText({ text });
  badgeShownUntil = Date.now() + 1400;
  // Then back to the due count (counted again: a restarted worker no longer knows it).
  badgeTimer = setTimeout(() => { badgeShownUntil = 0; refreshDueBadge(0); }, 1400);
}

// ---- Reviews due, on the toolbar icon ------------------------------------------------
// The number of notes, words and lines to review today (up to the daily 20), so you know
// without opening anything. Off with "Show how many are due" in the library's review.
// Re-counted when something it depends on changes, and every half hour (cards come due
// with time).
let dueCount = 0;
async function countDue() {
  const { reviewBadge = true } = await chrome.storage.sync.get({ reviewBadge: true });
  if (!reviewBadge) return 0;
  return OneClickReview.dueItems(await OneClickReview.load()).items.length;
}
function showDueBadge() {
  if (Date.now() < badgeShownUntil) return; // a shortcut's flash is showing
  chrome.action.setBadgeBackgroundColor({ color: '#3c4043' });
  chrome.action.setBadgeTextColor?.({ color: '#ffffff' });
  chrome.action.setBadgeText({ text: dueCount ? String(dueCount) : '' });
  chrome.action.setTitle({ title: dueCount ? `OneClickYT · ${dueCount} to review today` : 'OneClickYT' });
}
let badgeShownUntil = 0;
let dueTimer = null;
function refreshDueBadge(delay = 1200) {
  clearTimeout(dueTimer);
  dueTimer = setTimeout(async () => {
    try { dueCount = await countDue(); } catch { dueCount = 0; }
    showDueBadge();
  }, delay);
}
// Creating it again on every worker start would restart its clock, so only when missing.
chrome.alarms?.get('due-badge').then((alarm) => { if (!alarm) chrome.alarms.create('due-badge', { periodInMinutes: 30 }); });
chrome.alarms?.onAlarm.addListener((alarm) => { if (alarm.name === 'due-badge') refreshDueBadge(0); });
chrome.runtime.onInstalled.addListener(() => refreshDueBadge(0));
chrome.runtime.onStartup.addListener(() => refreshDueBadge(0));

const sendCommand = (tabId, name) =>
  chrome.tabs.sendMessage(tabId, { action: 'command', name }, { frameId: 0 });

chrome.commands.onCommand.addListener(async (name, activeTab) => {
  const { [TABS_KEY]: tabs = {} } = await chrome.storage.session.get(TABS_KEY);
  // The active tab first (when it is YouTube), then the most recently used ones.
  const candidates = Object.entries(tabs)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => Number(id));
  if (activeTab?.id && !candidates.includes(activeTab.id)) candidates.unshift(activeTab.id);
  else if (activeTab?.id) candidates.sort((a, b) => (b === activeTab.id) - (a === activeTab.id));

  for (const tabId of candidates.slice(0, 6)) {
    try {
      const response = await sendCommand(tabId, name);
      if (response?.ok) {
        markTabActive(tabId);
        flashBadge(response.badge || '✓');
        return;
      }
    } catch {
      // No OneClickYT on that tab (closed, navigated away, or not YouTube).
      if (tabId in tabs) {
        delete tabs[tabId];
        chrome.storage.session.set({ [TABS_KEY]: tabs });
      }
    }
  }
  flashBadge('?', '#6b6873');
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'yt:active') {
    if (sender.tab?.id) markTabActive(sender.tab.id);
    return false;
  }
  if (message?.type === 'open:library') {
    openLibrary();
    return false;
  }
  if (message?.type === 'notion:sync') {
    notionSync({ all: !!message.all }).then(sendResponse, (error) => sendResponse({ state: 'error', message: error?.message }));
    return true;
  }
  if (message?.type !== 'sponsorblock:segments') return false;
  getSegments(message.videoId, message.categories)
    .then(sendResponse)
    .catch(() => sendResponse({ ok: false, reason: 'network' }));
  return true;
});

// ---- Notes sync ------------------------------------------------------------------
// Opt-in: the library's Sync button sets `syncNotes` in sync storage, so turning it
// on reaches every computer on the same Chrome profile. Each video's notes are one
// sync item under the same `notes:<id>` key as in local storage.
//
// Copies are merged, never overwritten, so changes from two computers can't erase
// each other: notes are combined by id (for the same note, the copy from the more
// recently updated record wins), and a deleted note travels as a small
// `deleted: { id: time }` marker that removes it everywhere. Markers expire after
// 60 days. Chrome allows 8 KB per item and about 100 KB in total; videos that
// don't fit stay on this computer and are listed in the status.
const NOTE_KEY = /^notes:[\w-]{6,20}$/;
const TOMBS = 'syncTombs'; // local: { key: { noteId: deletedAt } } not yet in sync
const SYNC_STATUS = 'syncStatus'; // local: shown by the library
const TOMB_TTL = 60 * 86400000;
const ITEM_LIMIT = (chrome.storage.sync.QUOTA_BYTES_PER_ITEM || 8192) - 96;
const encoder = new TextEncoder();
const itemSize = (key, value) => encoder.encode(key + JSON.stringify(value)).length;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const EMPTY = { title: '', author: '', updatedAt: 0, items: [] };

let syncChain = Promise.resolve();
const inSyncChain = (task) => {
  syncChain = syncChain.then(task).catch((error) => setSyncStatus({ state: 'error', error: String(error) }));
  return syncChain;
};

const isSyncOn = async () => (await chrome.storage.sync.get({ syncNotes: false })).syncNotes;

function mergeRecords(a, b) {
  const now = Date.now();
  const deleted = {};
  for (const source of [a.deleted, b.deleted]) {
    for (const [id, at] of Object.entries(source || {})) {
      if (now - at < TOMB_TTL) deleted[id] = Math.max(deleted[id] || 0, at);
    }
  }
  const [older, newer] = (a.updatedAt || 0) <= (b.updatedAt || 0) ? [a, b] : [b, a];
  const items = new Map();
  for (const note of older.items || []) items.set(note.id, note);
  for (const note of newer.items || []) items.set(note.id, note);
  return {
    title: newer.title || older.title || '',
    author: newer.author || older.author || '',
    updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0),
    items: [...items.values()].filter((note) => !(note.id in deleted)).sort((x, y) => x.t - y.t),
    deleted
  };
}

const toLocal = ({ deleted, ...record }) => (record.items.length ? record : undefined);
const toRemote = (record) => (record.items.length || Object.keys(record.deleted).length ? record : undefined);

async function setSyncStatus(extra = {}) {
  const [remote, { [SYNC_STATUS]: previous = {} }] = await Promise.all([
    chrome.storage.sync.get(null), chrome.storage.local.get(SYNC_STATUS)
  ]);
  const synced = Object.entries(remote).filter(([key, value]) => NOTE_KEY.test(key) && value?.items?.length).length;
  const words = Object.entries(remote).filter(([key]) => WORD_KEY.test(key)).reduce((n, [, value]) => n + (value?.w?.length || 0), 0);
  const tooBig = extra.tooBig ?? previous.tooBig ?? [];
  const wordsLocal = extra.wordsLocal ?? previous.wordsLocal ?? 0;
  const reviewLocal = extra.reviewLocal ?? previous.reviewLocal ?? 0;
  const reviews = Object.entries(remote).filter(([key]) => REVIEW_KEY.test(key)).reduce((n, [, value]) => n + Object.keys(value?.e || {}).length, 0);
  const state = extra.state || (tooBig.length || wordsLocal ? 'partial' : 'ok');
  await chrome.storage.local.set({ [SYNC_STATUS]: { state, synced, words, wordsLocal, reviews, reviewLocal, tooBig, at: Date.now(), error: extra.error || '' } });
}

// Merge every given key between local and sync storage, writing each side once.
async function syncKeys(keys, removed = new Map()) {
  const [local, remote, { [TOMBS]: tombs = {} }] = await Promise.all([
    chrome.storage.local.get(keys), chrome.storage.sync.get(keys), chrome.storage.local.get(TOMBS)
  ]);
  const now = Date.now();
  const localSet = {};
  const localRemove = [];
  const remoteSet = {};
  const remoteRemove = [];
  for (const key of keys) {
    const l = local[key];
    const r = remote[key];
    const pending = { ...tombs[key] };
    for (const id of removed.get(key) || []) {
      if (!(id in pending) && !(id in (r?.deleted || {}))) pending[id] = now;
    }
    const merged = mergeRecords({ ...(l || EMPTY), deleted: pending }, r || { ...EMPTY, deleted: {} });
    const nextLocal = toLocal(merged);
    const nextRemote = toRemote(merged);
    if (!same(nextLocal, l)) nextLocal ? (localSet[key] = nextLocal) : localRemove.push(key);
    if (!same(nextRemote, r)) nextRemote ? (remoteSet[key] = nextRemote) : remoteRemove.push(key);
    tombs[key] = merged.deleted; // kept until it's safely in sync
  }

  if (Object.keys(localSet).length) await chrome.storage.local.set(localSet);
  if (localRemove.length) await chrome.storage.local.remove(localRemove);
  if (remoteRemove.length) await chrome.storage.sync.remove(remoteRemove);

  // Sync writes: one call when everything fits, else key by key until full.
  const tooBig = [];
  const fits = Object.entries(remoteSet).filter(([key, value]) => {
    if (itemSize(key, value) <= ITEM_LIMIT) return true;
    tooBig.push(value.title || key.slice(6));
    return false;
  });
  let full = false;
  const written = new Set();
  const write = async (entries) => {
    await chrome.storage.sync.set(Object.fromEntries(entries));
    entries.forEach(([key]) => written.add(key));
  };
  try {
    if (fits.length) await write(fits);
  } catch (error) {
    if (!/quota/i.test(String(error))) throw error;
    for (const entry of fits) {
      try {
        await write([entry]);
      } catch {
        full = true;
        break;
      }
    }
  }
  // Markers that reached sync no longer need a local copy.
  for (const key of keys) {
    if (written.has(key) || (!(key in remoteSet) && !full)) delete tombs[key];
    else if (!Object.keys(tombs[key] || {}).length) delete tombs[key];
  }
  await chrome.storage.local.set({ [TOMBS]: tombs });
  return { full, tooBig };
}

async function syncAll() {
  // Only the key names are needed here; getKeys skips reading every transcript and note.
  const keysOf = async (area) => (area.getKeys ? area.getKeys() : Object.keys(await area.get(null)));
  const [local, remote] = await Promise.all([keysOf(chrome.storage.local), keysOf(chrome.storage.sync)]);
  const keys = [...new Set([...local, ...remote])].filter((key) => NOTE_KEY.test(key));
  const { full, tooBig } = await syncKeys(keys);
  const words = await syncWords();
  const review = await syncReview();
  const extra = { tooBig, wordsLocal: words.localOnly, reviewLocal: review.localOnly };
  await setSyncStatus(full || words.full || review.full ? { state: 'full', ...extra } : extra);
}

// ---- Saved words sync -------------------------------------------------------------
// Words live locally as one `vocab` list (up to 2,000). In sync storage they're spread over
// 16 items, `vocab:0` … `vocab:f`, picked by a hash of the word's id, in a compact form:
//   { v: { videoId: title }, w: [[id, word, meaning, sentence, alt, lang, videoId, t, addedAt, editedAt]], d: { id: deletedAt } }
// Sentences are cut to 120 characters there and translations to 100 (they never change after
// saving, so the full ones stay wherever they were saved). The same word edited on two computers
// keeps the later edit; a deletion travels as a marker (60 days, also kept here) and beats any copy
// saved before it, so an Undo, which re-saves the word with a new edit time, still wins. Words get
// at most 48 KB of the ~100 KB sync storage (less when notes need it); each bucket syncs its newest
// words that fit and keeps the rest on this computer (reported as wordsLocal).
const WORD_KEY = /^vocab:[0-9a-f]$/;
const WORD_KEYS = [...'0123456789abcdef'].map((b) => `vocab:${b}`);
const WORD_TOMBS = 'syncWordTombs'; // local: { id: deletedAt } deletions made here
const WORD_BUDGET = 48 * 1024;
const wordBucket = (id) => {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `vocab:${(h % 16).toString(16)}`;
};
const wordStamp = (w) => w.editedAt || w.addedAt || 0;
const byAdded = (a, b) => (a.addedAt || 0) - (b.addedAt || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const encodeWord = (w) => [w.id, w.word, w.meaning || '', String(w.sentence || '').slice(0, 120), String(w.alt || '').slice(0, 100),
  w.lang || '', w.videoId || '', Math.floor(w.t || 0), w.addedAt || 0, w.editedAt || 0];
function decodeBucket(record) {
  const titles = record?.v || {};
  return (record?.w || []).filter(Array.isArray).map(([id, word, meaning, sentence, alt, lang, videoId, t, addedAt, editedAt]) => ({
    id: String(id), word: String(word || ''), meaning: String(meaning || ''), sentence: String(sentence || ''), alt: String(alt || ''),
    lang: String(lang || ''), videoId: String(videoId || ''), title: String(titles[videoId] || ''), t: Number(t) || 0,
    addedAt: Number(addedAt) || 0, ...(editedAt ? { editedAt: Number(editedAt) } : {})
  }));
}

// Merge local words with every sync bucket, writing each side only where it changed.
async function syncWords(removedIds = new Set()) {
  const [local, remote] = await Promise.all([
    chrome.storage.local.get(['vocab', WORD_TOMBS]), chrome.storage.sync.get(WORD_KEYS)
  ]);
  const now = Date.now();
  const localItems = Array.isArray(local.vocab?.items) ? local.vocab.items : [];
  const deleted = {};
  const remoteWords = new Map();
  for (const key of WORD_KEYS) {
    for (const [id, at] of Object.entries(remote[key]?.d || {})) deleted[id] = Math.max(deleted[id] || 0, Number(at) || 0);
    for (const word of decodeBucket(remote[key])) remoteWords.set(word.id, word);
  }
  // Deletions made here are kept until they expire, so one lost in a race is sent again.
  const tombs = { ...(local[WORD_TOMBS] || {}) };
  for (const id of removedIds) if (!(id in deleted) && !(id in tombs)) tombs[id] = now;
  for (const [id, at] of Object.entries(tombs)) {
    if (now - at >= TOMB_TTL) delete tombs[id];
    else deleted[id] = Math.max(deleted[id] || 0, at);
  }
  for (const [id, at] of Object.entries(deleted)) if (now - at >= TOMB_TTL) delete deleted[id];

  // The newer copy wins; on a tie, the same copy on every computer (so they agree).
  const merged = new Map(remoteWords);
  for (const word of localItems) {
    const other = merged.get(word.id);
    const mine = !other || wordStamp(word) > wordStamp(other)
      || (wordStamp(word) === wordStamp(other) && JSON.stringify(encodeWord(word)) >= JSON.stringify(encodeWord(other)));
    // Taking the other copy: keep the full sentence and translation saved here.
    merged.set(word.id, mine ? word : { ...other, sentence: word.sentence || other.sentence, alt: word.alt || other.alt, title: word.title || other.title });
  }
  for (const [id, word] of merged) {
    if (!(id in deleted)) continue;
    if (wordStamp(word) > deleted[id]) { // restored (Undo) after it was deleted
      delete deleted[id];
      delete tombs[id];
    } else {
      merged.delete(id);
    }
  }
  const items = [...merged.values()].sort(byAdded).slice(-2000);
  if (!same(items, localItems)) await chrome.storage.local.set({ vocab: { ...(local.vocab || {}), items } });

  // Back to the buckets: newest words first, as many as fit in this bucket's share.
  const all = await chrome.storage.sync.get(null);
  const others = Object.entries(all).reduce((n, [key, value]) => n + (WORD_KEY.test(key) ? 0 : itemSize(key, value)), 0);
  const quota = chrome.storage.sync.QUOTA_BYTES || 102400;
  const perBucket = Math.max(512, Math.min(ITEM_LIMIT, Math.floor(Math.min(WORD_BUDGET, quota - others - 4096) / WORD_KEYS.length)));
  const buckets = new Map(WORD_KEYS.map((key) => [key, { words: [], d: {} }]));
  for (const word of items) buckets.get(wordBucket(word.id)).words.push(word);
  for (const [id, at] of Object.entries(deleted)) buckets.get(wordBucket(id)).d[id] = at;
  const remoteSet = {};
  const remoteRemove = [];
  let localOnly = 0;
  for (const [key, { words, d }] of buckets) {
    const newest = [...words].sort((a, b) => wordStamp(b) - wordStamp(a) || byAdded(b, a));
    let record = null;
    for (let n = newest.length; n >= 0; n -= 1) {
      const kept = newest.slice(0, n).sort(byAdded);
      const v = {};
      for (const w of kept) if (w.videoId && w.title) v[w.videoId] = w.title.slice(0, 120);
      record = { v, w: kept.map(encodeWord), d };
      if (itemSize(key, record) <= perBucket) {
        localOnly += newest.length - n;
        break;
      }
      // Too big even with fewer words: shrink faster on big buckets.
      if (n > 40) n = Math.max(1, Math.floor(n * 0.9) + 1);
    }
    const empty = !record.w.length && !Object.keys(d).length;
    if (empty) {
      if (remote[key]) remoteRemove.push(key);
    } else if (!same(record, remote[key])) {
      remoteSet[key] = record;
    }
  }
  if (remoteRemove.length) await chrome.storage.sync.remove(remoteRemove);
  let full = false;
  try {
    if (Object.keys(remoteSet).length) await chrome.storage.sync.set(remoteSet);
  } catch (error) {
    if (!/quota/i.test(String(error))) throw error;
    full = true;
  }
  if (!same(tombs, local[WORD_TOMBS] || {})) {
    if (Object.keys(tombs).length) await chrome.storage.local.set({ [WORD_TOMBS]: tombs });
    else await chrome.storage.local.remove(WORD_TOMBS);
  }
  return { full, localOnly };
}

let wordTimer = null;
const wordRemoved = new Set();
function queueWordChange(change) {
  const after = new Set((change.newValue?.items || []).map((w) => w.id));
  for (const w of change.oldValue?.items || []) if (!after.has(w.id)) wordRemoved.add(w.id);
  for (const id of after) wordRemoved.delete(id); // put back before the batch went out (Undo)
  clearTimeout(wordTimer);
  wordTimer = setTimeout(() => {
    const removed = new Set(wordRemoved);
    wordRemoved.clear();
    inSyncChain(async () => {
      if (!(await isSyncOn())) return;
      const { full, localOnly } = await syncWords(removed);
      await setSyncStatus(full ? { state: 'full', wordsLocal: localOnly } : { wordsLocal: localOnly });
    });
  }, 1500);
}

// ---- Review progress sync ---------------------------------------------------------
// The spaced-review schedule (`reviewState` in local storage) follows you too, in 4 items
// `review:0` … `review:3`: { e: { key: [step (-1 = done with it), dueMinute, gradedMinute] } }.
// For each note or word the most recent grading wins. At most 12 KB (the most recently graded
// first); older entries stay on this computer. Nothing is ever deleted: an entry for a note that
// no longer exists is ignored by the review.
const REVIEW_KEY = /^review:[0-3]$/;
const REVIEW_KEYS = ['review:0', 'review:1', 'review:2', 'review:3'];
const REVIEW_BUDGET = 12 * 1024;
const MINUTE = 60000;
const hashBucket = (text, n) => {
  let h = 0;
  for (const c of String(text)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % n;
};
const encodeReview = (entry) => [entry.retired ? -1 : entry.step ?? 0, Math.round((entry.due || 0) / MINUTE), Math.round((entry.at || 0) / MINUTE)];
const decodeReview = ([step, due, at]) => (step === -1
  ? { step: 0, due: due * MINUTE, at: at * MINUTE, retired: true }
  : { step, due: due * MINUTE, at: at * MINUTE });

async function syncReview() {
  const [{ reviewState: localState = {} }, all] = await Promise.all([
    chrome.storage.local.get('reviewState'), chrome.storage.sync.get(null)
  ]);
  const remote = {};
  for (const key of REVIEW_KEYS) {
    for (const [id, packed] of Object.entries(all[key]?.e || {})) {
      if (Array.isArray(packed) && (!remote[id] || packed[2] > remote[id][2])) remote[id] = packed;
    }
  }
  // The later grading wins; on a tie the same copy on every computer (the exact local one when equal).
  const merged = { ...localState };
  for (const [id, packed] of Object.entries(remote)) {
    const mine = localState[id];
    const local = mine && JSON.stringify(encodeReview(mine));
    if (!mine || packed[2] > encodeReview(mine)[2] || (packed[2] === encodeReview(mine)[2] && JSON.stringify(packed) > local)) {
      merged[id] = decodeReview(packed);
    }
  }
  if (!same(merged, localState)) await chrome.storage.local.set({ reviewState: merged });

  const others = Object.entries(all).reduce((n, [key, value]) => n + (REVIEW_KEY.test(key) ? 0 : itemSize(key, value)), 0);
  const quota = chrome.storage.sync.QUOTA_BYTES || 102400;
  const perBucket = Math.max(256, Math.min(ITEM_LIMIT, Math.floor(Math.min(REVIEW_BUDGET, quota - others - 4096) / REVIEW_KEYS.length)));
  const buckets = REVIEW_KEYS.map(() => []);
  const newest = Object.entries(merged).sort((a, b) => (b[1].at || 0) - (a[1].at || 0) || (a[0] < b[0] ? -1 : 1));
  for (const [id, entry] of newest) buckets[hashBucket(id, REVIEW_KEYS.length)].push([id, encodeReview(entry)]);
  const set = {};
  const remove = [];
  let localOnly = 0;
  buckets.forEach((entries, i) => {
    const key = REVIEW_KEYS[i];
    const record = { e: {} };
    let size = itemSize(key, record);
    for (const [id, packed] of entries) {
      const add = encoder.encode(JSON.stringify(id) + JSON.stringify(packed)).length + 2;
      if (size + add > perBucket) { localOnly += 1; continue; }
      record.e[id] = packed;
      size += add;
    }
    if (!Object.keys(record.e).length) { if (all[key]) remove.push(key); }
    else if (!same(record, all[key])) set[key] = record;
  });
  if (remove.length) await chrome.storage.sync.remove(remove);
  let full = false;
  try {
    if (Object.keys(set).length) await chrome.storage.sync.set(set);
  } catch (error) {
    if (!/quota/i.test(String(error))) throw error;
    full = true;
  }
  return { full, localOnly };
}

let reviewTimer = null;
function queueReviewChange() {
  clearTimeout(reviewTimer);
  reviewTimer = setTimeout(() => {
    inSyncChain(async () => {
      if (!(await isSyncOn())) return;
      const { full, localOnly } = await syncReview();
      await setSyncStatus(full ? { state: 'full', reviewLocal: localOnly } : { reviewLocal: localOnly });
    });
  }, 2000);
}

// Local edits are batched: Chrome allows 120 sync writes a minute.
const pendingKeys = new Map(); // key -> Set of removed note ids
let pushTimer = null;
function queueLocalChange(key, change) {
  const removed = pendingKeys.get(key) || new Set();
  const after = new Set((change.newValue?.items || []).map((note) => note.id));
  for (const note of change.oldValue?.items || []) if (!after.has(note.id)) removed.add(note.id);
  for (const id of after) removed.delete(id); // put back before the batch went out (Undo)
  pendingKeys.set(key, removed);
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    const batch = new Map(pendingKeys);
    pendingKeys.clear();
    inSyncChain(async () => {
      if (!(await isSyncOn())) return;
      const { full, tooBig } = await syncKeys([...batch.keys()], batch);
      const { [SYNC_STATUS]: status = {} } = await chrome.storage.local.get(SYNC_STATUS);
      const titles = new Set(tooBig);
      const kept = (status.tooBig || []).filter((title) => !titles.has(title));
      await setSyncStatus(full ? { state: 'full', tooBig: [...kept, ...tooBig] } : { tooBig: [...kept, ...tooBig] });
    });
  }, 1500);
}

chrome.storage.onChanged.addListener((changes, area) => {
  if ((area === 'local' && Object.keys(changes).some(OneClickReview.isReviewKey)) || (area === 'sync' && changes.reviewBadge)) refreshDueBadge();
  if (area === 'sync' && changes.syncNotes) {
    const on = !!changes.syncNotes.newValue;
    inSyncChain(async () => {
      if (on) {
        await chrome.storage.local.set({ [SYNC_STATUS]: { state: 'pending', synced: 0, tooBig: [], at: Date.now() } });
        await syncAll();
      } else {
        // Stop syncing; notes and words stay on every computer.
        await chrome.storage.local.remove([SYNC_STATUS, TOMBS, WORD_TOMBS]);
      }
    });
  }
  if (area === 'local' && changes.vocab) queueWordChange(changes.vocab);
  if (area === 'local' && changes.reviewState) queueReviewChange();
  if (area === 'sync' && Object.keys(changes).some((key) => REVIEW_KEY.test(key))) queueReviewChange();
  if (area === 'sync' && Object.keys(changes).some((key) => WORD_KEY.test(key))) {
    inSyncChain(async () => {
      if (!(await isSyncOn())) return;
      const { full, localOnly } = await syncWords();
      await setSyncStatus(full ? { state: 'full', wordsLocal: localOnly } : { wordsLocal: localOnly });
    });
  }
  if (area === 'local' && changes[NOTION]) {
    const before = changes[NOTION].oldValue;
    const after = changes[NOTION].newValue;
    if (after?.databaseId && after.databaseId !== before?.databaseId) queueNotion(0);
  }
  const noteKeys = Object.keys(changes).filter((key) => NOTE_KEY.test(key));
  if (!noteKeys.length) return;
  if (area === 'local') queueNotion();
  if (area === 'local') noteKeys.forEach((key) => pruneFrames(key, changes[key].newValue));
  if (area === 'local') {
    noteKeys.forEach((key) => queueLocalChange(key, changes[key]));
  } else if (area === 'sync') {
    inSyncChain(async () => {
      if (!(await isSyncOn())) return;
      await syncKeys(noteKeys);
      await setSyncStatus();
    });
  }
});

// A note's frame goes when the note does (frames:<videoId> = { noteId: dataUrl }).
async function pruneFrames(noteKey, record) {
  const key = `frames:${noteKey.slice('notes:'.length)}`;
  const { [key]: stored } = await chrome.storage.local.get(key);
  if (!stored) return;
  const ids = new Set((record?.items || []).map((note) => note.id));
  const kept = Object.fromEntries(Object.entries(stored).filter(([id]) => ids.has(id)));
  if (Object.keys(kept).length === Object.keys(stored).length) return;
  if (Object.keys(kept).length) await chrome.storage.local.set({ [key]: kept });
  else await chrome.storage.local.remove(key);
}

// Catch up on anything missed while Chrome was closed.
chrome.runtime.onStartup.addListener(() => {
  inSyncChain(async () => {
    if (await isSyncOn()) await syncAll();
  });
  queueNotion(5000);
});

// ---- Notion -------------------------------------------------------------------------------
// A page per video in the user's own Notion database (scripts/notion.js), updated a few seconds
// after notes change. The token stays in chrome.storage.local on this computer.
const NOTION = 'notion'; // { token, databaseId, url, workspace, link }
const NOTION_STATE = 'notionState'; // { pages: { videoId: { pageId, anchorId, blocks, hash } } }
const NOTION_STATUS = 'notionStatus'; // { state: working | ok | error, at, message, ... }
const NOTION_ORIGIN = 'https://api.notion.com/*';
let notionTimer = null;
let notionRun = Promise.resolve();
let notionAgain = false;

function queueNotion(delay = 6000) {
  clearTimeout(notionTimer);
  notionTimer = setTimeout(() => notionSync(), delay);
}

// One run at a time; a change during a run means one more run after it.
function notionSync(options) {
  if (notionSync.busy) {
    notionAgain = true;
    return notionRun;
  }
  notionSync.busy = true;
  notionRun = runNotion(options).finally(() => {
    notionSync.busy = false;
    if (notionAgain) {
      notionAgain = false;
      queueNotion(1000);
    }
  });
  return notionRun;
}

async function setNotionStatus(status) {
  const value = { ...status, at: Date.now() };
  await chrome.storage.local.set({ [NOTION_STATUS]: value });
  return value;
}

async function runNotion({ all = false } = {}) {
  const { [NOTION]: config } = await chrome.storage.local.get(NOTION);
  if (!config?.token || !config.databaseId) return { state: 'off' };
  if (!(await chrome.permissions.contains({ origins: [NOTION_ORIGIN] }))) {
    return setNotionStatus({ state: 'error', code: 'permission', message: 'OneClickYT needs permission to reach Notion — open the Notion dialog in the library and connect again.' });
  }
  const stored = await chrome.storage.local.get(null);
  const videos = Object.entries(stored)
    .filter(([key, value]) => NOTE_KEY.test(key) && Array.isArray(value?.items))
    .map(([key, value]) => ({ id: key.slice('notes:'.length), title: value.title, author: value.author, updatedAt: value.updatedAt, items: value.items }));
  const state = all ? { pages: Object.fromEntries(Object.entries(stored[NOTION_STATE]?.pages || {}).map(([id, page]) => [id, { ...page, hash: '' }])) } : stored[NOTION_STATE] || {};
  const previous = stored[NOTION_STATUS] || {};
  await setNotionStatus({ ...previous, state: 'working', done: 0, total: 0 });
  try {
    const result = await OneClickNotion.sync({
      token: config.token,
      databaseId: config.databaseId,
      videos,
      state,
      // Writing the progress also keeps the worker awake through a long first sync.
      onProgress: (done, total) => chrome.storage.local.set({ [NOTION_STATUS]: { ...previous, state: 'working', done, total, at: Date.now() } })
    });
    await chrome.storage.local.set({ [NOTION_STATE]: result.state });
    return setNotionStatus({
      state: result.failed ? 'error' : 'ok',
      code: result.failed ? 'some' : '',
      message: result.failed ? `${result.failed} page${result.failed === 1 ? '' : 's'} couldn’t be written: ${result.errors[0] || ''}` : '',
      pages: Object.keys(result.state.pages).length,
      last: { created: result.created, updated: result.updated, removed: result.removed }
    });
  } catch (error) {
    if (error.partial) await chrome.storage.local.set({ [NOTION_STATE]: error.partial });
    return setNotionStatus({ ...previous, state: 'error', code: error.code || 'error', message: error.message || 'Notion sync stopped' });
  }
}

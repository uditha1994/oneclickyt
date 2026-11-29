// Service worker: context menus, SponsorBlock lookups, and global keyboard
// shortcuts routed to the YouTube tab you used last.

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
  badgeTimer = setTimeout(() => chrome.action.setBadgeText({ text: '' }), 1400);
}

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
  const tooBig = extra.tooBig ?? previous.tooBig ?? [];
  const state = extra.state || (tooBig.length ? 'partial' : 'ok');
  await chrome.storage.local.set({ [SYNC_STATUS]: { state, synced, tooBig, at: Date.now(), error: extra.error || '' } });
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
  const [local, remote] = await Promise.all([chrome.storage.local.get(null), chrome.storage.sync.get(null)]);
  const keys = [...new Set([...Object.keys(local), ...Object.keys(remote)])].filter((key) => NOTE_KEY.test(key));
  const { full, tooBig } = await syncKeys(keys);
  await setSyncStatus(full ? { state: 'full', tooBig } : { tooBig });
}

// Local edits are batched: Chrome allows 120 sync writes a minute.
const pendingKeys = new Map(); // key -> Set of removed note ids
let pushTimer = null;
function queueLocalChange(key, change) {
  const removed = pendingKeys.get(key) || new Set();
  const after = new Set((change.newValue?.items || []).map((note) => note.id));
  for (const note of change.oldValue?.items || []) if (!after.has(note.id)) removed.add(note.id);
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
  if (area === 'sync' && changes.syncNotes) {
    const on = !!changes.syncNotes.newValue;
    inSyncChain(async () => {
      if (on) {
        await chrome.storage.local.set({ [SYNC_STATUS]: { state: 'pending', synced: 0, tooBig: [], at: Date.now() } });
        await syncAll();
      } else {
        // Stop syncing; notes stay on every computer.
        await chrome.storage.local.remove([SYNC_STATUS, TOMBS]);
      }
    });
  }
  const noteKeys = Object.keys(changes).filter((key) => NOTE_KEY.test(key));
  if (!noteKeys.length) return;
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

// Catch up on anything missed while Chrome was closed.
chrome.runtime.onStartup.addListener(() => {
  inSyncChain(async () => {
    if (await isSyncOn()) await syncAll();
  });
});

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

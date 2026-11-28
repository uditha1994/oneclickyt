// Service worker: right-click Picture-in-Picture, and SponsorBlock lookups.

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
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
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

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'sponsorblock:segments') return false;
  getSegments(message.videoId, message.categories)
    .then(sendResponse)
    .catch(() => sendResponse({ ok: false, reason: 'network' }));
  return true;
});

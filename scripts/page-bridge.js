// Runs in the page's MAIN world so it can reach YouTube's own player API
// (#movie_player, or #shorts-player on Shorts). The isolated content script
// talks to it through DOM events whose payloads are JSON strings, which
// cross worlds safely.
(() => {
  if (window.__oneClickYTBridge) return;
  window.__oneClickYTBridge = true;

  const REQUEST = 'oneclickyt:request';
  const RESPONSE = 'oneclickyt:response';

  const player = () => {
    const shorts = location.pathname.startsWith('/shorts/');
    const p = document.getElementById(shorts ? 'shorts-player' : 'movie_player')
      || document.getElementById('movie_player');
    return p && typeof p.getPlaybackQuality === 'function' ? p : null;
  };

  const levels = (p) => (p?.getAvailableQualityLevels?.() || []).filter((q) => q !== 'auto');

  // ---- Chapters ---------------------------------------------------------------
  // YouTube ships chapters inside its page data (ytInitialData on first load,
  // the navigation response after in-app navigation). Search those for
  // chapterRenderer entries, but only in data that belongs to the current video.
  let lastNavigationData = null;
  document.addEventListener('yt-navigate-finish', (event) => {
    lastNavigationData = event.detail?.response?.response || null;
  });

  const dataVideoId = (data) => data?.currentVideoEndpoint?.watchEndpoint?.videoId;

  function collectChapters(root) {
    const chapters = [];
    const markers = [];
    const stack = [root];
    let visited = 0;
    while (stack.length && visited < 300000) {
      const node = stack.pop();
      visited += 1;
      if (!node || typeof node !== 'object') continue;
      if (node.chapterRenderer) {
        const c = node.chapterRenderer;
        chapters.push({ title: c.title?.simpleText || '', start: (c.timeRangeStartMillis || 0) / 1000 });
        continue;
      }
      if (node.macroMarkersListItemRenderer) {
        const m = node.macroMarkersListItemRenderer;
        const start = m.onTap?.watchEndpoint?.startTimeSeconds;
        if (Number.isFinite(start)) markers.push({ title: m.title?.simpleText || '', start });
        continue;
      }
      for (const key in node) {
        const value = node[key];
        if (value && typeof value === 'object') stack.push(value);
      }
    }
    const list = chapters.length ? chapters : markers;
    const seen = new Set();
    return list
      .filter((c) => !seen.has(c.start) && seen.add(c.start))
      .sort((a, b) => a.start - b.start);
  }

  function getChapters(videoId) {
    const candidates = [lastNavigationData, window.ytInitialData];
    for (const data of candidates) {
      if (!data || dataVideoId(data) !== videoId) continue;
      const chapters = collectChapters(data);
      if (chapters.length >= 2) return chapters;
    }
    return [];
  }

  const methods = {
    getState() {
      const p = player();
      if (!p) return null;
      const data = p.getVideoData?.() || {};
      return {
        videoId: data.video_id || '',
        quality: p.getPlaybackQuality(),
        qualities: levels(p),
        volume: p.getVolume?.(),
        muted: p.isMuted?.(),
        title: data.title || '',
        author: data.author || '',
        isAd: p.classList.contains('ad-showing')
      };
    },

    setQuality(code) {
      const p = player();
      if (!p) return false;
      p.setPlaybackQualityRange?.(code, code);
      p.setPlaybackQuality?.(code);
      return true;
    },

    // Returns { videoId, quality } once levels are known, otherwise null so
    // the caller can retry when the stream has loaded further.
    setHighestQuality() {
      const p = player();
      const available = levels(p);
      if (!available.length) return null;
      methods.setQuality(available[0]); // YouTube lists levels highest first
      return { videoId: p.getVideoData?.().video_id || '', quality: available[0] };
    },

    setVolume(volume) {
      const p = player();
      if (!p?.setVolume) return false;
      if (volume > 0) p.unMute?.();
      p.setVolume(volume);
      return true;
    },

    setSpeed(rate) {
      const p = player();
      // The player API caps at 2x; go to the media element for faster rates.
      if (rate <= 2 && p?.setPlaybackRate) {
        p.setPlaybackRate(rate);
        return true;
      }
      const video = p?.querySelector('video') || document.querySelector('video');
      if (!video) return false;
      video.playbackRate = rate;
      return true;
    },

    getChapters(videoId) {
      return getChapters(videoId);
    },

    seekTo(seconds) {
      const p = player();
      if (!p?.seekTo) return false;
      p.seekTo(Math.max(0, seconds), true);
      return true;
    }
  };

  window.addEventListener(REQUEST, (event) => {
    let message;
    try {
      message = JSON.parse(event.detail);
    } catch {
      return;
    }
    const { id, method, args = [] } = message || {};
    if (!Object.hasOwn(methods, method)) return;

    let result = null;
    try {
      result = methods[method](...args);
    } catch {
      result = null;
    }
    window.dispatchEvent(new CustomEvent(RESPONSE, { detail: JSON.stringify({ id, result }) }));
  });
})();

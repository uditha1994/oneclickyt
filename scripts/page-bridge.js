// Runs in the page's MAIN world so it can reach YouTube's own player API
// (#movie_player, or #shorts-player on Shorts). The isolated content script
// talks to it through DOM events whose payloads are JSON strings, which
// cross worlds safely.
(() => {
  // Versioned: after an extension update, an older bridge may still live in this tab.
  // A new protocol name keeps the two from answering each other's requests.
  if (window.__oneClickYTBridge2) return;
  window.__oneClickYTBridge2 = true;

  const REQUEST = 'oneclickyt:request:2';
  const RESPONSE = 'oneclickyt:response:2';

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

  // ---- Transcript ---------------------------------------------------------------
  // Bare caption URLs now come back empty: the player signs its own caption
  // requests. A passive PerformanceObserver notes the signed URL whenever the
  // player fetches captions (nothing is patched). If captions are off, they are
  // switched on for a moment, with the text hidden, so the player signs one.
  // That URL then serves any of the video's caption tracks as timed JSON.
  const captionUrls = new Map(); // videoId -> signed timedtext URL
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.name.includes('/api/timedtext')) continue;
        try {
          const url = new URL(entry.name);
          const v = url.searchParams.get('v');
          if (v && (url.searchParams.has('pot') || url.searchParams.has('signature'))) captionUrls.set(v, entry.name);
        } catch { /* not a URL */ }
      }
    }).observe({ type: 'resource', buffered: true });
  } catch { /* PerformanceObserver unavailable */ }

  const textOf = (value) => value?.simpleText || (value?.runs || []).map((r) => r.text).join('') || '';

  // Languages YouTube can machine-translate captions into (for the dual-language transcript).
  function translationLanguages(p) {
    const list = p?.getPlayerResponse?.()?.captions?.playerCaptionsTracklistRenderer?.translationLanguages || [];
    return list.map((l) => ({ lang: l.languageCode, name: textOf(l.languageName) || l.languageCode }));
  }

  function captionTracks(p, videoId) {
    const response = p?.getPlayerResponse?.();
    if (!response || response.videoDetails?.videoId !== videoId) return null;
    const list = response.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
    return list.map((t) => ({
      lang: t.languageCode,
      kind: t.kind === 'asr' ? 'asr' : '',
      name: textOf(t.name) || t.languageCode
    }));
  }

  // The track YouTube itself would show: the one on screen, else one in the
  // page language, else English, else the first written track, else auto-generated.
  function preferredTrack(p, tracks, wanted) {
    const index = (lang, kind) => tracks.findIndex((t) => t.lang === lang && (kind === undefined || t.kind === kind));
    if (wanted?.lang) {
      const i = index(wanted.lang, wanted.kind || '');
      if (i >= 0) return i;
    }
    const current = p.getOption?.('captions', 'track');
    if (current?.languageCode) {
      const i = index(current.languageCode, current.kind === 'asr' ? 'asr' : '');
      if (i >= 0) return i;
    }
    // The track YouTube marks as this video's own default (its spoken language).
    const list = p.getPlayerResponse?.()?.captions?.playerCaptionsTracklistRenderer;
    const audio = list?.audioTracks?.[list.defaultAudioTrackIndex ?? 0];
    if (Number.isInteger(audio?.defaultCaptionTrackIndex) && tracks[audio.defaultCaptionTrackIndex]) {
      return audio.defaultCaptionTrackIndex;
    }
    const hl = (window.ytcfg?.get?.('HL') || navigator.language || 'en').split(/[-_]/)[0];
    for (const lang of [hl, 'en']) {
      const i = tracks.findIndex((t) => t.lang.split('-')[0] === lang && !t.kind);
      if (i >= 0) return i;
    }
    const written = tracks.findIndex((t) => !t.kind);
    if (written >= 0) return written;
    // Only auto-generated tracks: prefer the page language, then English, before the first one.
    for (const lang of [hl, 'en']) {
      const i = tracks.findIndex((t) => t.lang.split('-')[0] === lang);
      if (i >= 0) return i;
    }
    return 0;
  }

  // Are captions showing? The CC button is the source of truth (getOption can report a
  // track even while captions are off).
  const captionsOn = (p) => {
    if (typeof p.isSubtitlesOn === 'function') return !!p.isSubtitlesOn();
    return document.querySelector('.ytp-subtitles-button')?.getAttribute('aria-pressed') === 'true';
  };

  async function signedCaptionUrl(p, videoId, track) {
    if (captionUrls.has(videoId)) return captionUrls.get(videoId);
    const wasOn = captionsOn(p);
    const before = wasOn ? p.getOption?.('captions', 'track') || {} : {};
    const root = document.documentElement;
    root.setAttribute('data-ocyt-cc-quiet', '');
    try {
      p.loadModule?.('captions');
      p.setOption?.('captions', 'track', { languageCode: track.lang });
      for (let waited = 0; waited < 5000 && !captionUrls.has(videoId); waited += 100) await sleep(100);
    } finally {
      // Put captions back as they were: off stays off.
      if (wasOn && before.languageCode) {
        p.setOption?.('captions', 'track', before);
      } else {
        p.setOption?.('captions', 'track', {});
        if (captionsOn(p)) p.toggleSubtitles?.();
        if (captionsOn(p)) p.unloadModule?.('captions');
      }
      setTimeout(() => root.removeAttribute('data-ocyt-cc-quiet'), 400);
    }
    return captionUrls.get(videoId) || null;
  }

  async function fetchTrack(signed, track, tlang = '') {
    const url = new URL(signed);
    url.searchParams.set('lang', track.lang);
    if (track.kind) url.searchParams.set('kind', track.kind);
    else url.searchParams.delete('kind');
    // tlang asks YouTube to machine-translate the track into another language.
    if (tlang) url.searchParams.set('tlang', tlang);
    else url.searchParams.delete('tlang');
    url.searchParams.set('fmt', 'json3');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(url, { credentials: 'include', signal: controller.signal }).finally(() => clearTimeout(timer));
    const text = response.ok ? await response.text() : '';
    if (!text) return null;
    const lines = [];
    for (const event of JSON.parse(text).events || []) {
      if (!event.segs) continue;
      const line = event.segs.map((s) => s.utf8 || '').join('').replace(/\s+/g, ' ').trim();
      if (!line || line === lines[lines.length - 1]?.text) continue;
      lines.push({ start: Math.round((event.tStartMs || 0) / 100) / 10, text: line });
    }
    return track.kind === 'asr' ? mergeFragments(lines) : lines;
  }

  // Auto-generated captions arrive in 2–3 second fragments. Join them into
  // sentence-sized lines so the transcript reads like text.
  function mergeFragments(lines) {
    const merged = [];
    for (const line of lines) {
      const last = merged[merged.length - 1];
      const ended = !last || /[.?!…]["')\]]?$/.test(last.text) || last.text.length >= 90 || /^\[.*\]$/.test(line.text);
      if (ended || line.start - last.start > 12) merged.push({ ...line });
      else last.text += ` ${line.text}`;
    }
    return merged;
  }

  async function getTranscript(videoId, wanted) {
    const p = player();
    // During an ad the player loads the ad's captions, not the video's: don't touch them now.
    if (p?.classList.contains('ad-showing')) return { ok: false, reason: 'ad' };
    const tracks = captionTracks(p, videoId);
    if (!tracks) return { ok: false, reason: 'loading' };
    if (!tracks.length) return { ok: false, reason: 'none' };
    const index = preferredTrack(p, tracks, wanted);
    const track = tracks[index];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const signed = await signedCaptionUrl(p, videoId, track);
      if (!signed) return { ok: false, reason: 'blocked', tracks, track: index };
      try {
        const lines = await fetchTrack(signed, track);
        if (lines?.length) return { ok: true, videoId, tracks, track: index, lines, translations: translationLanguages(p) };
      } catch { /* fall through to a fresh signature */ }
      captionUrls.delete(videoId); // stale signature: ask the player for a new one
    }
    return { ok: false, reason: 'empty', tracks, track: index };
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

    getTranscript(videoId, wanted) {
      return getTranscript(videoId, wanted);
    },

    // The video's caption tracks, the default one and the translation languages, without
    // touching the captions (used with YouTube's transcript panel).
    getCaptionInfo(videoId) {
      const p = player();
      const tracks = captionTracks(p, videoId);
      if (!tracks) return null;
      return { tracks, track: tracks.length ? preferredTrack(p, tracks, null) : -1, translations: translationLanguages(p) };
    },

    // A second language for the same video: another caption track, or a machine translation.
    async getSecondTrack(videoId, second) {
      const p = player();
      if (p?.classList.contains('ad-showing')) return { ok: false, reason: 'ad' };
      const tracks = captionTracks(p, videoId);
      if (!tracks?.length) return { ok: false, reason: 'none' };
      const own = second.translateFrom ? null : tracks.find((t) => t.lang === second.lang && t.kind === (second.kind || ''));
      const base = own || tracks[preferredTrack(p, tracks, second.translateFrom)];
      const signed = await signedCaptionUrl(p, videoId, base);
      if (!signed) return { ok: false, reason: 'blocked' };
      try {
        const lines = await fetchTrack(signed, base, own ? '' : second.lang);
        return lines?.length ? { ok: true, lines } : { ok: false, reason: 'empty' };
      } catch {
        return { ok: false, reason: 'error' };
      }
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

    const reply = (result) =>
      window.dispatchEvent(new CustomEvent(RESPONSE, { detail: JSON.stringify({ id, result: result ?? null }) }));
    let result;
    try {
      result = methods[method](...args);
    } catch {
      result = null;
    }
    // Some methods (the transcript) are async.
    if (result && typeof result.then === 'function') result.then(reply, () => reply(null));
    else reply(result);
  });
})();

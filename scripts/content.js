// Isolated-world content script. Owns the message protocol with the popup,
// the volume-boost audio graph, and the background features (skip ads, auto HD).
// Guarded so a second injection from the popup doesn't double-register.
if (!globalThis.__oneClickYTContent) {
  globalThis.__oneClickYTContent = true;

  const settings = { skipAds: false, autoHD: false };
  const boost = new WeakMap(); // video -> { ctx, gain }
  let boostLevel = 1;

  const getVideo = () =>
    document.querySelector('#movie_player video') || document.querySelector('video');

  // ---- Bridge to the MAIN-world player API --------------------------------
  let nextId = 0;
  function callPlayer(method, ...args) {
    return new Promise((resolve) => {
      const id = `${Date.now()}-${nextId++}`;
      const timer = setTimeout(() => {
        window.removeEventListener('oneclickyt:response', onResponse);
        resolve(null);
      }, 800);
      function onResponse(event) {
        let message;
        try {
          message = JSON.parse(event.detail);
        } catch {
          return;
        }
        if (message?.id !== id) return;
        clearTimeout(timer);
        window.removeEventListener('oneclickyt:response', onResponse);
        resolve(message.result);
      }
      window.addEventListener('oneclickyt:response', onResponse);
      window.dispatchEvent(
        new CustomEvent('oneclickyt:request', { detail: JSON.stringify({ id, method, args }) })
      );
    });
  }

  // ---- Volume boost (Web Audio gain above 100%) ----------------------------
  function setBoost(video, level) {
    boostLevel = level;
    let graph = boost.get(video);
    if (!graph) {
      if (level <= 1) return; // never build the graph until it's needed
      try {
        const ctx = new AudioContext();
        const source = ctx.createMediaElementSource(video);
        const gain = ctx.createGain();
        source.connect(gain).connect(ctx.destination);
        graph = { ctx, gain };
        boost.set(video, graph);
      } catch (error) {
        console.warn('[OneClickYT] Volume boost unavailable:', error);
        return;
      }
    }
    graph.ctx.resume?.();
    graph.gain.gain.value = level;
  }

  async function setVolume(percent) {
    const video = getVideo();
    if (!video) return false;
    const value = Math.max(0, Math.min(200, Number(percent) || 0));
    const base = Math.min(value, 100);
    const ok = await callPlayer('setVolume', base);
    if (!ok) {
      video.muted = base === 0;
      video.volume = base / 100;
    }
    setBoost(video, value > 100 ? value / 100 : 1);
    return true;
  }

  // ---- Theater mode ---------------------------------------------------------
  const isTheater = () => !!document.querySelector('ytd-watch-flexy[theater]');

  function setTheater(enable) {
    if (isTheater() === enable) return true;
    const button = document.querySelector('.ytp-size-button');
    if (!button) return false;
    button.click();
    return true;
  }

  // ---- State snapshot for the popup ------------------------------------------
  async function getState() {
    const video = getVideo();
    if (!video) return { ok: true, hasVideo: false };
    const player = (await callPlayer('getState')) || {};
    const baseVolume = Number.isFinite(player.volume) ? player.volume : Math.round(video.volume * 100);
    return {
      ok: true,
      hasVideo: true,
      title: player.title || document.title.replace(/ - YouTube$/, ''),
      author: player.author || '',
      quality: player.quality || null,
      qualities: player.qualities || [],
      speed: video.playbackRate,
      volume: boostLevel > 1 ? Math.round(boostLevel * 100) : (player.muted ? 0 : baseVolume),
      currentTime: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      paused: video.paused,
      theater: isTheater(),
      pip: document.pictureInPictureElement === video,
      isAd: !!player.isAd
    };
  }

  // ---- Skip ads ----------------------------------------------------------------
  let adTimer = null;
  function checkAds() {
    const player = document.getElementById('movie_player');
    if (!player?.classList.contains('ad-showing')) return;
    const skip = document.querySelector(
      '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern'
    );
    if (skip) {
      skip.click();
      return;
    }
    const video = getVideo();
    if (video && Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = video.duration;
    }
  }

  function syncAdWatcher() {
    clearInterval(adTimer);
    adTimer = settings.skipAds ? setInterval(checkAds, 500) : null;
  }

  // ---- Auto HD -------------------------------------------------------------------
  let lastHDSource = null;
  async function applyAutoHD() {
    if (!settings.autoHD) return;
    const video = getVideo();
    if (!video || video.currentSrc === lastHDSource) return;
    const picked = await callPlayer('setHighestQuality');
    if (picked) lastHDSource = video.currentSrc;
  }

  document.addEventListener('playing', applyAutoHD, true);
  document.addEventListener('yt-navigate-finish', () => {
    lastHDSource = null;
    setTimeout(applyAutoHD, 1000);
  });

  // ---- Settings ------------------------------------------------------------------
  chrome.storage.sync.get(settings, (stored) => {
    Object.assign(settings, stored);
    syncAdWatcher();
    applyAutoHD();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    if (changes.skipAds) settings.skipAds = !!changes.skipAds.newValue;
    if (changes.autoHD) settings.autoHD = !!changes.autoHD.newValue;
    syncAdWatcher();
    if (changes.autoHD?.newValue) {
      lastHDSource = null;
      applyAutoHD();
    }
  });

  // ---- Message protocol ----------------------------------------------------------
  const handlers = {
    ping: () => ({ ok: true }),
    getState,
    setQuality: async ({ quality }) => ({ ok: !!(await callPlayer('setQuality', quality)) }),
    setSpeed: async ({ speed }) => ({ ok: !!(await callPlayer('setSpeed', Number(speed))) }),
    setVolume: async ({ volume }) => ({ ok: await setVolume(volume) }),
    setTheater: ({ value }) => ({ ok: setTheater(!!value) }),
    togglePlay: () => {
      const video = getVideo();
      if (!video) return { ok: false };
      video.paused ? video.play() : video.pause();
      return { ok: true, paused: video.paused };
    }
  };

  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    const handler = handlers[request?.action];
    if (!handler) return false;
    Promise.resolve(handler(request))
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true; // keep the channel open for the async response
  });
}

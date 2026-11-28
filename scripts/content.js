// Isolated-world content script. Owns the message protocol with the popup,
// the volume-boost audio graph, and the background features (skip ads, auto HD,
// sticky fast speeds). Guarded so a second injection doesn't double-register.
if (!globalThis.__oneClickYTContent) {
  globalThis.__oneClickYTContent = true;

  const settings = { skipAds: false, autoHD: false };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const isShorts = () => location.pathname.startsWith('/shorts/');

  const getPlayerEl = () =>
    (isShorts() && document.getElementById('shorts-player')) || document.getElementById('movie_player');

  const getVideo = () => getPlayerEl()?.querySelector('video') || document.querySelector('video');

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

  // ---- Volume boost ---------------------------------------------------------
  // Web Audio gain above 100%, followed by a limiter so loud boosts don't clip.
  // The graph is only built when the AudioContext can actually run: routing a
  // video through a suspended context would silence it.
  const graphs = new WeakMap(); // video -> { ctx, gain }
  let boostLevel = 1;

  async function ensureGraph(video) {
    const existing = graphs.get(video);
    if (existing) return existing;

    const ctx = new AudioContext();
    if (ctx.state !== 'running') {
      await Promise.race([ctx.resume().catch(() => {}), sleep(300)]);
    }
    if (ctx.state !== 'running') {
      ctx.close();
      return null;
    }

    const source = ctx.createMediaElementSource(video);
    const gain = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    source.connect(gain).connect(limiter).connect(ctx.destination);

    const graph = { ctx, gain };
    graphs.set(video, graph);
    return graph;
  }

  // If Chrome suspends the context later, wake it on the next page interaction.
  document.addEventListener('pointerdown', () => {
    const graph = graphs.get(getVideo());
    if (graph?.ctx.state === 'suspended') graph.ctx.resume();
  }, true);

  async function setBoost(video, level) {
    if (level <= 1 && !graphs.has(video)) {
      boostLevel = 1;
      return true;
    }
    const graph = await ensureGraph(video);
    if (!graph) return false;
    boostLevel = level;
    // Ease to the new level instead of jumping, which avoids audible clicks.
    graph.gain.gain.setTargetAtTime(level, graph.ctx.currentTime, 0.03);
    return true;
  }

  async function setVolume(percent) {
    const video = getVideo();
    if (!video) return { ok: false };
    const value = Math.max(0, Math.min(200, Number(percent) || 0));
    const base = Math.min(value, 100);
    if (!(await callPlayer('setVolume', base))) {
      video.muted = base === 0;
      video.volume = base / 100;
    }
    const boosted = await setBoost(video, value > 100 ? value / 100 : 1);
    return { ok: true, blocked: value > 100 && !boosted };
  }

  // ---- Speed (rates above 2x are re-applied on each new video) ---------------
  let desiredRate = null;
  let selfRateChange = false;
  let videoStartedAt = 0;

  async function setSpeed(rate) {
    desiredRate = rate;
    selfRateChange = true;
    const ok = !!(await callPlayer('setSpeed', rate));
    setTimeout(() => { selfRateChange = false; }, 100);
    return ok;
  }

  document.addEventListener('loadeddata', (event) => {
    if (event.target !== getVideo()) return;
    videoStartedAt = Date.now();
    if (desiredRate > 2 && !adActive) {
      setTimeout(() => { if (!adActive) setSpeed(desiredRate); }, 300);
    }
  }, true);

  // A speed change made in YouTube's own menu becomes the new preference,
  // ignoring the resets YouTube does itself when a video starts.
  document.addEventListener('ratechange', (event) => {
    const video = event.target;
    if (video !== getVideo() || selfRateChange || adActive) return;
    if (Date.now() - videoStartedAt > 2000) desiredRate = video.playbackRate;
  }, true);

  // ---- Theater mode ---------------------------------------------------------
  const isTheater = () => !!document.querySelector('ytd-watch-flexy[theater]');

  function setTheater(enable) {
    if (isTheater() === enable) return true;
    const button = document.querySelector('.ytp-size-button');
    if (!button) return false;
    button.click();
    return true;
  }

  // ---- Skip ads -----------------------------------------------------------------
  // Reacts to the player's "ad-showing" class instead of polling. While an ad
  // runs it clicks Skip as soon as it appears, otherwise fast-forwards it muted.
  const SKIP_SELECTOR = '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern';
  let adActive = false;
  let adTimer = null;
  let adRestore = null;
  let adsSkipped = 0;
  let adObserver = null;
  let observedPlayer = null;

  function speedThroughAd() {
    const skip = document.querySelector(SKIP_SELECTOR);
    if (skip) {
      skip.click();
      return;
    }
    const video = getVideo();
    if (!video) return;
    video.muted = true;
    if (video.playbackRate !== 16) video.playbackRate = 16;
  }

  function onPlayerClassChange() {
    const showing = !!getPlayerEl()?.classList.contains('ad-showing');
    if (showing && !adActive && settings.skipAds) {
      adActive = true;
      adsSkipped += 1;
      const video = getVideo();
      adRestore = video ? { muted: video.muted, rate: video.playbackRate } : null;
      speedThroughAd();
      adTimer = setInterval(speedThroughAd, 250);
    } else if (!showing && adActive) {
      adActive = false;
      clearInterval(adTimer);
      const video = getVideo();
      if (video && adRestore) {
        video.muted = adRestore.muted;
        video.playbackRate = desiredRate ?? (adRestore.rate === 16 ? 1 : adRestore.rate);
      }
      adRestore = null;
      applyAutoHD();
    }
  }

  function watchPlayer() {
    const player = getPlayerEl();
    if (!player || player === observedPlayer) return;
    adObserver?.disconnect();
    observedPlayer = player;
    adObserver = new MutationObserver(onPlayerClassChange);
    adObserver.observe(player, { attributes: true, attributeFilter: ['class'] });
    onPlayerClassChange();
  }

  // ---- Auto HD -------------------------------------------------------------------
  // Picks the best quality once per video, and never overrides a quality the
  // user chose by hand for that video.
  let hdAppliedFor = null;
  let manualQualityFor = null;
  let hdBusy = false;

  async function applyAutoHD() {
    if (!settings.autoHD || hdBusy || adActive) return;
    hdBusy = true;
    try {
      const state = await callPlayer('getState');
      if (!state || state.isAd) return;
      if (state.videoId && (state.videoId === hdAppliedFor || state.videoId === manualQualityFor)) return;
      const result = await callPlayer('setHighestQuality');
      if (result) hdAppliedFor = result.videoId || state.videoId;
    } finally {
      hdBusy = false;
    }
  }

  document.addEventListener('playing', (event) => {
    if (event.target === getVideo()) applyAutoHD();
  }, true);

  document.addEventListener('yt-navigate-finish', () => {
    watchPlayer();
    setTimeout(applyAutoHD, 800);
  });

  // ---- State snapshot for the popup ----------------------------------------------
  async function getState() {
    const video = getVideo();
    if (!video) return { ok: true, hasVideo: false };
    const player = (await callPlayer('getState')) || {};
    const baseVolume = Number.isFinite(player.volume) ? player.volume : Math.round(video.volume * 100);
    const muted = player.muted ?? video.muted;
    return {
      ok: true,
      hasVideo: true,
      videoId: player.videoId || '',
      title: player.title || document.title.replace(/ - YouTube$/, ''),
      author: player.author || '',
      quality: player.quality || null,
      qualities: player.qualities || [],
      speed: adActive ? (desiredRate ?? 1) : video.playbackRate,
      volume: boostLevel > 1 ? Math.round(boostLevel * 100) : (muted && !adActive ? 0 : baseVolume),
      currentTime: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      paused: video.paused,
      theater: isTheater(),
      isWatch: location.pathname === '/watch',
      isShorts: isShorts(),
      pip: document.pictureInPictureElement === video,
      isAd: !!player.isAd,
      adsSkipped
    };
  }

  // ---- Settings ------------------------------------------------------------------
  chrome.storage.sync.get(settings, (stored) => {
    Object.assign(settings, stored);
    watchPlayer();
    applyAutoHD();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    if (changes.skipAds) {
      settings.skipAds = !!changes.skipAds.newValue;
      watchPlayer();
      onPlayerClassChange();
    }
    if (changes.autoHD) {
      settings.autoHD = !!changes.autoHD.newValue;
      hdAppliedFor = null;
      applyAutoHD();
    }
  });

  // ---- Message protocol ----------------------------------------------------------
  async function seekTo(seconds) {
    const video = getVideo();
    if (!video) return { ok: false };
    const target = Math.max(0, Math.min(seconds, video.duration || seconds));
    if (!(await callPlayer('seekTo', target))) video.currentTime = target;
    return { ok: true, currentTime: target };
  }

  const handlers = {
    ping: () => ({ ok: true }),
    getState,
    setQuality: async ({ quality }) => {
      const state = await callPlayer('getState');
      manualQualityFor = state?.videoId || null;
      return { ok: !!(await callPlayer('setQuality', quality)) };
    },
    setSpeed: async ({ speed }) => ({ ok: await setSpeed(Number(speed)) }),
    setVolume: ({ volume }) => setVolume(volume),
    setTheater: ({ value }) => ({ ok: setTheater(!!value) }),
    seek: ({ time }) => seekTo(Number(time)),
    seekBy: ({ delta }) => seekTo((getVideo()?.currentTime || 0) + Number(delta)),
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

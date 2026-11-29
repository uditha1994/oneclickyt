// Isolated-world content script. Owns the message protocol with the popup,
// the volume-boost audio graph, and the background features: skip ads, auto HD,
// sticky / per-channel speed, resume, A–B loop, frame capture, focus mode,
// smart skipping, transcripts, per-video memory and the global shortcuts.
// Guarded so a second injection doesn't double-register.
if (!globalThis.__oneClickYTContent) {
  globalThis.__oneClickYTContent = true;

  const settings = {
    skipAds: false,
    autoHD: false,
    resume: true,
    channelSpeed: false,
    focus: { recs: false, comments: false, shorts: false, endcards: false },
    sponsorBlock: false,
    sbCategories: ['sponsor', 'selfpromo', 'interaction'],
    silenceSkip: false,
    videoMemory: true
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const isShorts = () => location.pathname.startsWith('/shorts/');

  const getPlayerEl = () =>
    (isShorts() && document.getElementById('shorts-player')) || document.getElementById('movie_player');

  const getVideo = () => getPlayerEl()?.querySelector('video') || document.querySelector('video');

  function currentVideoId() {
    if (isShorts()) return location.pathname.split('/')[2] || null;
    return new URLSearchParams(location.search).get('v');
  }

  const isAdShowing = () => !!getPlayerEl()?.classList.contains('ad-showing');

  // ---- Bridge to the MAIN-world player API --------------------------------
  let nextId = 0;
  const callPlayer = (method, ...args) => callPlayerWithin(800, method, ...args);
  function callPlayerWithin(timeout, method, ...args) {
    return new Promise((resolve) => {
      const id = `${Date.now()}-${nextId++}`;
      const timer = setTimeout(() => {
        window.removeEventListener('oneclickyt:response', onResponse);
        resolve(null);
      }, timeout);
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

  // ---- Page styles: focus mode + in-player toast -------------------------------
  const style = document.createElement('style');
  style.id = 'oneclickyt-style';
  style.textContent = `
    html[data-ocyt-recs] ytd-browse[page-subtype="home"] ytd-rich-grid-renderer,
    html[data-ocyt-recs] ytd-watch-flexy #related,
    html[data-ocyt-recs] ytd-watch-next-secondary-results-renderer,
    html[data-ocyt-recs] .ytp-autonav-endscreen-countdown-overlay { display: none !important; }

    html[data-ocyt-comments] ytd-watch-flexy #comments,
    html[data-ocyt-comments] ytd-comments#comments { display: none !important; }

    html[data-ocyt-shorts] ytd-reel-shelf-renderer,
    html[data-ocyt-shorts] ytd-rich-shelf-renderer[is-shorts],
    html[data-ocyt-shorts] ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
    html[data-ocyt-shorts] grid-shelf-view-model:has(ytm-shorts-lockup-view-model),
    html[data-ocyt-shorts] ytd-video-renderer:has(a[href^="/shorts/"]),
    html[data-ocyt-shorts] ytd-guide-entry-renderer:has(a[title="Shorts"]),
    html[data-ocyt-shorts] ytd-mini-guide-entry-renderer[aria-label="Shorts"] { display: none !important; }

    html[data-ocyt-endcards] .ytp-ce-element,
    html[data-ocyt-endcards] .ytp-endscreen-content,
    html[data-ocyt-endcards] .ytp-cards-teaser { display: none !important; }

    html[data-ocyt-filter] #movie_player video,
    html[data-ocyt-filter] #shorts-player video {
      filter: brightness(var(--ocyt-brightness, 1)) contrast(var(--ocyt-contrast, 1)) saturate(var(--ocyt-saturate, 1)) !important;
    }
    html[data-ocyt-mirror] #movie_player video,
    html[data-ocyt-mirror] #shorts-player video { transform: scaleX(-1) !important; }

    .oneclickyt-toast {
      position: absolute; left: 50%; top: 16px; z-index: 70;
      translate: -50% 0; display: flex; align-items: center; gap: 12px;
      padding: 8px 8px 8px 14px; border-radius: 10px;
      font: 500 13px/1.3 Roboto, system-ui, sans-serif; color: #fff;
      background: rgb(15 15 18 / .88); box-shadow: 0 8px 24px rgb(0 0 0 / .35);
      transition: opacity .25s, translate .25s; pointer-events: auto;
    }
    .oneclickyt-toast[hidden] { display: flex !important; opacity: 0; translate: -50% -8px; pointer-events: none; }
    .oneclickyt-toast button {
      font: 600 12px/1 Roboto, system-ui, sans-serif; color: #fff; cursor: pointer;
      padding: 7px 10px; border: 0; border-radius: 7px; background: #ff3b3f;
    }
    .oneclickyt-osd {
      position: absolute; left: 50%; top: 50%; z-index: 71; translate: -50% -50%;
      padding: 10px 18px; border-radius: 12px; pointer-events: none;
      font: 600 16px/1.3 Roboto, system-ui, sans-serif; color: #fff; white-space: nowrap;
      max-width: 80%; overflow: hidden; text-overflow: ellipsis;
      background: rgb(15 15 18 / .72); box-shadow: 0 8px 24px rgb(0 0 0 / .35);
      transition: opacity .2s, scale .2s;
    }
    .oneclickyt-osd[hidden] { display: block !important; opacity: 0; scale: .94; }

    /* While a transcript loads, captions switch on for a moment: keep them invisible. */
    html[data-ocyt-cc-quiet] .ytp-caption-window-container { opacity: 0 !important; }
  `;
  (document.head || document.documentElement).appendChild(style);

  function applyFocus() {
    const root = document.documentElement;
    for (const key of ['recs', 'comments', 'shorts', 'endcards']) {
      root.toggleAttribute(`data-ocyt-${key}`, !!settings.focus?.[key]);
    }
  }

  // In-player toast with one action (Undo, Start over…). A new toast waits for
  // the current one instead of replacing it, so no Undo is lost.
  let toastTimer = null;
  let toastActive = false;
  const toastQueue = [];
  function showPlayerToast(text, actionLabel, onAction) {
    const player = getPlayerEl();
    if (!player) return;
    if (toastActive) {
      if (toastQueue.length < 3) toastQueue.push([text, actionLabel, onAction]);
      return;
    }
    let toast = player.querySelector('.oneclickyt-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'oneclickyt-toast';
      toast.hidden = true;
      player.appendChild(toast);
    }
    const done = () => {
      if (!toastActive) return;
      toastActive = false;
      clearTimeout(toastTimer);
      toast.hidden = true;
      const next = toastQueue.shift();
      if (next) setTimeout(() => showPlayerToast(...next), 350);
    };
    const label = document.createElement('span');
    label.textContent = text;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = actionLabel;
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      onAction();
      done();
    });
    toast.replaceChildren(label, button);
    toastActive = true;
    requestAnimationFrame(() => { toast.hidden = false; });
    toastTimer = setTimeout(done, 7000);
  }

  // Short on-screen confirmation for global shortcuts, like YouTube's own bezel.
  let osdTimer = null;
  function showOsd(text) {
    const player = getPlayerEl();
    if (!player) return;
    let osd = player.querySelector('.oneclickyt-osd');
    if (!osd) {
      osd = document.createElement('div');
      osd.className = 'oneclickyt-osd';
      osd.hidden = true;
      player.appendChild(osd);
    }
    osd.textContent = text;
    requestAnimationFrame(() => { osd.hidden = false; });
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => { osd.hidden = true; }, 1100);
  }

  const formatTime = (seconds) => {
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
  };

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
    // Tap the original signal (before boost) for silence detection.
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);

    const graph = { ctx, gain, analyser, buffer: new Float32Array(analyser.fftSize) };
    graphs.set(video, graph);
    return graph;
  }

  // If Chrome suspends the context later, wake it on the next page interaction.
  // A click on the page is also the moment a blocked audio graph can start.
  document.addEventListener('pointerdown', () => {
    const graph = graphs.get(getVideo());
    if (graph?.ctx.state === 'suspended') graph.ctx.resume();
    if (settings.silenceSkip && silenceBlocked) syncSilenceSkip();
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

  // ---- Speed: sticky fast rates and per-channel memory ------------------------
  let desiredRate = null;
  let selfRateChange = false;
  let videoStartedAt = 0;

  async function currentChannel() {
    return (await callPlayer('getState'))?.author || null;
  }

  async function rememberChannelSpeed(rate) {
    if (!settings.channelSpeed) return;
    const channel = await currentChannel();
    if (!channel) return;
    const { channelSpeeds = {} } = await chrome.storage.local.get('channelSpeeds');
    if (rate === 1) delete channelSpeeds[channel];
    else channelSpeeds[channel] = rate;
    chrome.storage.local.set({ channelSpeeds });
  }

  async function setSpeed(rate, { remember = false } = {}) {
    if (silenceFast) {
      silenceFast = false;
      silentSince = null;
    }
    desiredRate = rate;
    selfRateChange = true;
    const ok = !!(await callPlayer('setSpeed', rate));
    setTimeout(() => { selfRateChange = false; }, 100);
    if (ok && remember) rememberChannelSpeed(rate);
    return ok;
  }

  // A speed change made in YouTube's own menu becomes the new preference,
  // ignoring the resets YouTube does itself when a video starts.
  document.addEventListener('ratechange', (event) => {
    const video = event.target;
    if (video !== getVideo() || selfRateChange || adActive) return;
    if (Date.now() - videoStartedAt > 2000) {
      desiredRate = video.playbackRate;
      rememberChannelSpeed(video.playbackRate);
    }
  }, true);

  // ---- Resume where you left off ------------------------------------------------
  const RESUME_MIN_DURATION = 300; // only for videos of 5 minutes or more
  const RESUME_LIMIT = 300; // keep this many videos
  let lastResumeSave = 0;

  async function savePosition() {
    const video = getVideo();
    const id = currentVideoId();
    if (!settings.resume || !id || isShorts() || isAdShowing() || !video) return;
    if (!(video.duration >= RESUME_MIN_DURATION)) return;
    const { resumePositions = {} } = await chrome.storage.local.get('resumePositions');
    if (video.currentTime < 15 || video.currentTime > video.duration - 20) {
      if (!(id in resumePositions)) return;
      delete resumePositions[id];
    } else {
      resumePositions[id] = { t: Math.floor(video.currentTime), at: Date.now() };
      const ids = Object.keys(resumePositions);
      if (ids.length > RESUME_LIMIT) {
        ids.sort((a, b) => resumePositions[a].at - resumePositions[b].at)
          .slice(0, ids.length - RESUME_LIMIT)
          .forEach((old) => delete resumePositions[old]);
      }
    }
    chrome.storage.local.set({ resumePositions });
  }

  document.addEventListener('timeupdate', (event) => {
    if (event.target !== getVideo() || Date.now() - lastResumeSave < 5000) return;
    lastResumeSave = Date.now();
    savePosition();
  }, true);
  document.addEventListener('pause', (event) => {
    if (event.target === getVideo()) savePosition();
  }, true);

  async function maybeResume(video, id) {
    if (!settings.resume || isShorts() || new URLSearchParams(location.search).has('t')) return;
    if (!(video.duration >= RESUME_MIN_DURATION)) return;
    const { resumePositions = {} } = await chrome.storage.local.get('resumePositions');
    const saved = resumePositions[id];
    if (!saved || saved.t < 15 || Math.abs(video.currentTime - saved.t) < 5) return;
    video.currentTime = saved.t;
    showPlayerToast(`Resumed at ${formatTime(saved.t)}`, 'Start over', () => { video.currentTime = 0; });
  }

  // Runs once per video, after any pre-roll ad: resume + channel speed + sticky fast speed.
  let preparedFor = null;
  async function prepareVideo() {
    const video = getVideo();
    const id = currentVideoId();
    if (!video || !id || id === preparedFor || isAdShowing() || !(video.duration > 0)) return;
    preparedFor = id;
    videoStartedAt = Date.now();
    toastQueue.length = 0;
    resetLoopFor(id);
    loadSegments();
    if (settings.silenceSkip) syncSilenceSkip();

    const memory = await restoreMemory(id);
    if (loop.enabled && loop.videoId === id) {
      // A restored loop wins over resuming: go straight to the section.
      if (video.currentTime < loop.a || video.currentTime > loop.b) video.currentTime = loop.a;
      showPlayerToast(`Loop restored · ${formatTime(loop.a)} → ${formatTime(loop.b)}`, 'Clear', () => setLoop({ clear: true }));
    } else {
      await maybeResume(video, id);
    }
    if (memory?.filters) {
      showPlayerToast('Picture settings restored for this video', 'Reset', () => setFilters({ reset: true }));
    }

    let rate = null;
    if (settings.channelSpeed) {
      const channel = await currentChannel();
      const { channelSpeeds = {} } = await chrome.storage.local.get('channelSpeeds');
      rate = channel ? channelSpeeds[channel] ?? null : null;
    }
    if (rate === null && desiredRate > 2) rate = desiredRate;
    if (rate !== null && Math.abs(video.playbackRate - rate) > 0.001) await setSpeed(rate);
  }

  document.addEventListener('loadeddata', (event) => {
    if (event.target === getVideo()) setTimeout(prepareVideo, 300);
  }, true);

  // ---- A–B loop and repeat --------------------------------------------------------
  const loop = { a: null, b: null, enabled: false, videoId: null };
  let loopTimer = null;

  function syncLoopTimer() {
    clearInterval(loopTimer);
    loopTimer = null;
    if (loop.enabled && loop.a !== null && loop.b !== null && loop.b > loop.a) {
      loopTimer = setInterval(() => {
        const video = getVideo();
        if (!video || isAdShowing()) return;
        if (video.currentTime >= loop.b || video.ended) {
          video.currentTime = loop.a;
          if (video.paused) video.play();
        }
      }, 100);
    }
  }

  function resetLoopFor(id) {
    if (loop.videoId === id) return;
    Object.assign(loop, { a: null, b: null, enabled: false, videoId: id });
    syncLoopTimer();
  }

  function setLoop({ a, b, enabled, clear }) {
    resetLoopFor(currentVideoId());
    if (clear) Object.assign(loop, { a: null, b: null, enabled: false });
    if (a !== undefined) loop.a = a === null ? null : Math.max(0, Number(a));
    if (b !== undefined) loop.b = b === null ? null : Math.max(0, Number(b));
    if (loop.a !== null && loop.b !== null && loop.b < loop.a) [loop.a, loop.b] = [loop.b, loop.a];
    if (enabled !== undefined) loop.enabled = !!enabled;
    // Setting B after A turns the loop on, which is what people expect.
    if (b !== undefined && b !== null && loop.a !== null && enabled === undefined) loop.enabled = true;
    if (loop.a === null || loop.b === null) loop.enabled = false;
    syncLoopTimer();
    const video = getVideo();
    if (loop.enabled && video && (video.currentTime < loop.a || video.currentTime > loop.b)) {
      video.currentTime = loop.a;
    }
    rememberForVideo(loop.videoId, {
      loop: loop.a === null && loop.b === null ? null : { a: loop.a, b: loop.b, enabled: loop.enabled }
    });
    return { ok: true, loop: { a: loop.a, b: loop.b, enabled: loop.enabled } };
  }

  // ---- Frame capture ------------------------------------------------------------------
  async function captureFrame({ mode }) {
    const video = getVideo();
    if (!video?.videoWidth) return { ok: false };
    const scale = mode === 'copy' ? Math.min(1, 1920 / video.videoWidth) : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

    if (mode === 'copy') return { ok: true, dataUrl: canvas.toDataURL('image/png') };

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return { ok: false };
    const title = ((await callPlayer('getState'))?.title || document.title.replace(/ - YouTube$/, '') || 'frame')
      .replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title} — ${formatTime(video.currentTime).replace(/:/g, '-')}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return { ok: true };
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

  let adWallStart = 0;
  let adLongest = 0;

  function speedThroughAd() {
    const current = getVideo();
    if (current && Number.isFinite(current.duration) && current.duration < 600) {
      adLongest = Math.max(adLongest, current.duration);
    }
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
    const showing = isAdShowing();
    if (showing && !adActive && settings.skipAds) {
      adActive = true;
      adsSkipped += 1;
      adWallStart = performance.now();
      adLongest = 0;
      const video = getVideo();
      adRestore = video ? { muted: video.muted, rate: video.playbackRate } : null;
      speedThroughAd();
      adTimer = setInterval(speedThroughAd, 250);
    } else if (!showing && adActive) {
      adActive = false;
      clearInterval(adTimer);
      stats.ads += Math.max(0, adLongest - (performance.now() - adWallStart) / 1000);
      const video = getVideo();
      if (video && adRestore) {
        video.muted = adRestore.muted;
        video.playbackRate = desiredRate ?? (adRestore.rate === 16 ? 1 : adRestore.rate);
      }
      adRestore = null;
    }
    if (!showing) {
      prepareVideo();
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

  // ---- Silence skipping ---------------------------------------------------------------
  // Listens to the audio through an analyser and fast-forwards while it's quiet,
  // then drops back to the normal speed the moment speech returns.
  const SILENCE_RMS = 0.01; // about -40 dBFS
  const SILENCE_MIN_MS = 250;
  const SILENCE_FACTOR = 2.5; // fast-forward relative to the normal speed
  const SILENCE_MAX_RATE = 4; // Chrome mutes audio above 4x
  let silenceTimer = null;
  let silentSince = null;
  let silenceFast = false;
  let silenceNormalRate = 1;
  let silenceBlocked = false;

  function setRateQuietly(video, rate) {
    selfRateChange = true;
    video.playbackRate = rate;
    setTimeout(() => { selfRateChange = false; }, 100);
  }

  function exitSilenceFast(video) {
    if (!silenceFast) return;
    silenceFast = false;
    if (video) setRateQuietly(video, silenceNormalRate);
  }

  function checkSilence() {
    const video = getVideo();
    const graph = video && graphs.get(video);
    if (!graph || video.paused || adActive || isAdShowing()) {
      exitSilenceFast(video);
      silentSince = null;
      return;
    }
    graph.analyser.getFloatTimeDomainData(graph.buffer);
    let sum = 0;
    for (let i = 0; i < graph.buffer.length; i += 4) sum += graph.buffer[i] * graph.buffer[i];
    const rms = Math.sqrt(sum / (graph.buffer.length / 4));
    const now = performance.now();
    if (rms < SILENCE_RMS) {
      silentSince ??= now;
      if (!silenceFast && now - silentSince >= SILENCE_MIN_MS) {
        silenceNormalRate = video.playbackRate;
        const fast = Math.min(SILENCE_MAX_RATE, Math.max(2, silenceNormalRate * SILENCE_FACTOR));
        if (fast > silenceNormalRate) {
          silenceFast = true;
          setRateQuietly(video, fast);
        }
      }
    } else {
      silentSince = null;
      exitSilenceFast(video);
    }
  }

  async function syncSilenceSkip() {
    clearInterval(silenceTimer);
    silenceTimer = null;
    const video = getVideo();
    if (!settings.silenceSkip) {
      exitSilenceFast(video);
      silenceBlocked = false;
      return;
    }
    silenceBlocked = video ? !(await ensureGraph(video)) : false;
    silenceTimer = setInterval(checkSilence, 50);
  }

  // ---- SponsorBlock ------------------------------------------------------------------
  const SEGMENT_LABELS = {
    sponsor: 'sponsor', selfpromo: 'self-promotion', intro: 'intro', outro: 'outro',
    interaction: 'reminder', music_offtopic: 'non-music part', preview: 'preview', filler: 'filler'
  };
  let segments = [];
  let segmentsFor = null;
  let segmentStatus = 'off';
  const ignoredSegments = new Set();

  async function loadSegments(force = false) {
    const id = currentVideoId();
    if (!settings.sponsorBlock || !id) {
      segments = [];
      segmentsFor = null;
      segmentStatus = settings.sponsorBlock ? 'ok' : 'off';
      return;
    }
    if (!force && id === segmentsFor) return;
    segmentsFor = id;
    segments = [];
    ignoredSegments.clear();
    try {
      const result = await chrome.runtime.sendMessage({
        type: 'sponsorblock:segments', videoId: id, categories: settings.sbCategories
      });
      if (segmentsFor !== id) return;
      segments = result?.ok ? result.segments : [];
      segmentStatus = result?.ok ? 'ok' : result?.reason || 'error';
      // Not loaded (no permission yet, offline): allow a retry on the next play.
      if (!result?.ok) segmentsFor = null;
    } catch {
      segmentStatus = 'error';
    }
  }

  function checkSegments(video) {
    if (!segments.length || video.paused || adActive || isAdShowing()) return;
    const t = video.currentTime;
    for (const segment of segments) {
      if (ignoredSegments.has(segment.uuid)) continue;
      if (t >= segment.start && t < segment.end - 0.4) {
        const target = Math.min(segment.end, video.duration || segment.end);
        stats.sponsor += Math.max(0, target - t) / (video.playbackRate || 1);
        video.currentTime = target;
        showPlayerToast(`Skipped ${SEGMENT_LABELS[segment.category] || segment.category}`, 'Undo', () => {
          ignoredSegments.add(segment.uuid);
          video.currentTime = segment.start;
        });
        return;
      }
    }
  }

  // ---- Time saved --------------------------------------------------------------------
  // Seconds of wall-clock time saved versus watching at 1x, by source.
  const stats = { speed: 0, silence: 0, sponsor: 0, ads: 0 };
  let lastTick = performance.now();
  const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD

  async function flushStats() {
    const delta = { ...stats };
    if (!Object.values(delta).some((v) => v > 0.5)) return;
    Object.keys(stats).forEach((key) => { stats[key] = 0; });
    const { timeSaved = {} } = await chrome.storage.local.get('timeSaved');
    const total = timeSaved.total || {};
    const day = timeSaved.day === today() ? timeSaved.today || {} : {};
    for (const [key, value] of Object.entries(delta)) {
      total[key] = (total[key] || 0) + value;
      day[key] = (day[key] || 0) + value;
    }
    await chrome.storage.local.set({ timeSaved: { total, day: today(), today: day } });
  }

  setInterval(() => {
    const now = performance.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    const video = getVideo();
    if (!video) return;
    if (!video.paused && !adActive && !isAdShowing() && dt < 1) {
      const rate = video.playbackRate;
      const normal = silenceFast ? silenceNormalRate : rate;
      // Media time advanced minus wall time = time saved versus 1x.
      // Split between your chosen speed and the silence fast-forward.
      if (normal > 1) stats.speed += (dt * rate * (normal - 1)) / normal;
      if (silenceFast) stats.silence += (dt * (rate - normal)) / normal;
    }
    checkSegments(video);
  }, 200);
  setInterval(flushStats, 15000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushStats(); });
  window.addEventListener('pagehide', () => { flushStats(); });

  // ---- Video filters ------------------------------------------------------------------
  const DEFAULT_FILTERS = { brightness: 1, contrast: 1, saturate: 1, mirror: false };
  const filters = { ...DEFAULT_FILTERS };
  const filtersAreDefault = () => Object.keys(DEFAULT_FILTERS).every((key) => filters[key] === DEFAULT_FILTERS[key]);

  function applyFilters() {
    const root = document.documentElement;
    const tinted = filters.brightness !== 1 || filters.contrast !== 1 || filters.saturate !== 1;
    root.toggleAttribute('data-ocyt-filter', tinted);
    root.toggleAttribute('data-ocyt-mirror', filters.mirror);
    root.style.setProperty('--ocyt-brightness', String(filters.brightness));
    root.style.setProperty('--ocyt-contrast', String(filters.contrast));
    root.style.setProperty('--ocyt-saturate', String(filters.saturate));
  }

  function setFilters(change) {
    for (const key of ['brightness', 'contrast', 'saturate']) {
      if (change[key] !== undefined) filters[key] = Math.min(2, Math.max(0.3, Number(change[key]) || 1));
    }
    if (change.mirror !== undefined) filters.mirror = !!change.mirror;
    if (change.reset) Object.assign(filters, DEFAULT_FILTERS);
    applyFilters();
    rememberFiltersSoon();
    return { ok: true, filters: { ...filters } };
  }

  // ---- Per-video memory: picture settings and loop points --------------------------------
  // Saved as you change them, restored when the same video opens again.
  const MEMORY_LIMIT = 300;
  let memoryWrites = Promise.resolve();

  function rememberForVideo(id, patch) {
    if (!settings.videoMemory || !id || isShorts()) return;
    memoryWrites = memoryWrites.then(async () => {
      const { videoMemory = {} } = await chrome.storage.local.get('videoMemory');
      const entry = { ...videoMemory[id], ...patch };
      for (const [key, value] of Object.entries(patch)) if (value === null) delete entry[key];
      if (entry.filters || entry.loop) {
        entry.at = Date.now();
        videoMemory[id] = entry;
      } else {
        delete videoMemory[id];
      }
      const ids = Object.keys(videoMemory);
      if (ids.length > MEMORY_LIMIT) {
        ids.sort((x, y) => videoMemory[x].at - videoMemory[y].at)
          .slice(0, ids.length - MEMORY_LIMIT)
          .forEach((old) => delete videoMemory[old]);
      }
      await chrome.storage.local.set({ videoMemory });
    }).catch(() => {});
  }

  let filterMemoryTimer = null;
  function rememberFiltersSoon() {
    const id = currentVideoId();
    clearTimeout(filterMemoryTimer);
    filterMemoryTimer = setTimeout(() => {
      rememberForVideo(id, { filters: filtersAreDefault() ? null : { ...filters } });
    }, 600);
  }

  async function restoreMemory(id) {
    if (!settings.videoMemory || isShorts()) return null;
    const { videoMemory = {} } = await chrome.storage.local.get('videoMemory');
    const entry = videoMemory[id] || null;
    // Picture settings belong to the video they were made for.
    Object.assign(filters, DEFAULT_FILTERS, entry?.filters);
    applyFilters();
    if (entry?.loop && loop.videoId === id) {
      const { a = null, b = null, enabled = false } = entry.loop;
      Object.assign(loop, { a, b, enabled: !!enabled && a !== null && b !== null && b > a });
      syncLoopTimer();
    }
    return entry;
  }

  // ---- Chapters --------------------------------------------------------------------------
  // From YouTube's page data first, then from timestamps in the description.
  const toSeconds = (stamp) => stamp.split(':').reduce((total, part) => total * 60 + Number(part), 0);

  function chaptersFromDescription() {
    const box = document.querySelector('ytd-watch-metadata #description-inline-expander')
      || document.querySelector('#description-inline-expander, ytd-watch-metadata #description, #description');
    const text = box?.textContent || '';
    const found = [];
    for (const line of text.split('\n')) {
      const match = line.match(/^\s*(?:[-•▶►]\s*)?\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*[-–—:|]?\s*(\S.*?)\s*$/);
      if (match) found.push({ start: toSeconds(match[1]), title: match[2].slice(0, 120) });
    }
    const seen = new Set();
    const list = found
      .filter((c) => !seen.has(c.start) && seen.add(c.start))
      .sort((a, b) => a.start - b.start);
    return list.length >= 3 && list[0].start === 0 ? list : [];
  }

  const chapterCache = { id: null, list: [] };
  async function getChapters() {
    const id = currentVideoId();
    if (!id) return { ok: true, videoId: null, chapters: [] };
    if (chapterCache.id === id && chapterCache.list.length) return { ok: true, videoId: id, chapters: chapterCache.list };
    let list = (await callPlayer('getChapters', id)) || [];
    if (!list.length) list = chaptersFromDescription();
    if (list.length) Object.assign(chapterCache, { id, list });
    return { ok: true, videoId: id, chapters: list };
  }

  // ---- Transcript ---------------------------------------------------------------------------
  const transcriptCache = new Map(); // `${videoId}|${lang}|${kind}` -> result
  async function getTranscript({ lang, kind } = {}) {
    const id = currentVideoId();
    if (!id) return { ok: false, reason: 'none' };
    const key = `${id}|${lang || ''}|${kind || ''}`;
    if (transcriptCache.has(key)) return transcriptCache.get(key);
    const result = (await callPlayerWithin(12000, 'getTranscript', id, lang ? { lang, kind: kind || '' } : null))
      || { ok: false, reason: 'error' };
    if (result.ok) {
      const track = result.tracks[result.track];
      transcriptCache.set(key, result);
      transcriptCache.set(`${id}|${track.lang}|${track.kind}`, result);
      while (transcriptCache.size > 12) transcriptCache.delete(transcriptCache.keys().next().value);
    }
    return result;
  }

  // ---- Global shortcuts (chrome.commands, routed here by the service worker) ----------------
  function chapterIndexAt(list, time) {
    let index = 0;
    list.forEach((chapter, i) => { if (chapter.start <= time + 0.25) index = i; });
    return index;
  }

  async function addBookmark(video) {
    const id = currentVideoId();
    const t = Math.floor(video.currentTime);
    const key = `notes:${id}`;
    const chapter = chapterCache.id === id && chapterCache.list.length
      ? chapterCache.list[chapterIndexAt(chapterCache.list, t)] : null;
    const player = (await callPlayer('getState')) || {};
    const data = (await chrome.storage.local.get(key))[key] || {};
    const item = { id: crypto.randomUUID(), t, text: chapter?.title ? `Bookmark · ${chapter.title}` : 'Bookmark', bookmark: true };
    await chrome.storage.local.set({
      [key]: {
        title: player.title || data.title || document.title.replace(/ - YouTube$/, ''),
        author: player.author || data.author || '',
        updatedAt: Date.now(),
        items: [...(data.items || []), item]
      }
    });
    showOsd(`★ Bookmarked ${formatTime(t)}`);
    return { ok: true, badge: '★' };
  }

  async function runCommand(name) {
    const video = getVideo();
    if (!video || !currentVideoId()) return { ok: false };
    switch (name) {
      case 'toggle-play':
        if (video.paused) await video.play().catch(() => {});
        else video.pause();
        showOsd(video.paused ? 'Paused' : 'Playing');
        return { ok: true, badge: video.paused ? '❚❚' : '▶' };
      case 'seek-back':
      case 'seek-forward': {
        const delta = name === 'seek-back' ? -10 : 10;
        await seekTo(video.currentTime + delta);
        showOsd(delta < 0 ? '−10 s' : '+10 s');
        return { ok: true, badge: delta < 0 ? '-10' : '+10' };
      }
      case 'speed-up':
      case 'speed-down': {
        const current = silenceFast ? silenceNormalRate : video.playbackRate;
        const step = name === 'speed-up' ? 0.25 : -0.25;
        const next = Math.round(Math.min(3, Math.max(0.25, current + step)) * 100) / 100;
        await setSpeed(next, { remember: true });
        showOsd(`Speed ${next}×`);
        return { ok: true, badge: `${next}x` };
      }
      case 'next-chapter':
      case 'prev-chapter': {
        const { chapters } = await getChapters();
        if (!chapters.length) {
          showOsd('No chapters in this video');
          return { ok: true, badge: '–' };
        }
        const time = video.currentTime;
        let index = chapterIndexAt(chapters, time);
        if (name === 'next-chapter') index = Math.min(chapters.length - 1, index + 1);
        else if (time - chapters[index].start < 3) index = Math.max(0, index - 1);
        await seekTo(chapters[index].start);
        showOsd(chapters[index].title || `Chapter ${index + 1}`);
        return { ok: true, badge: String(index + 1) };
      }
      case 'add-bookmark':
        return addBookmark(video);
      default:
        return { ok: false };
    }
  }

  // Tell the service worker which YouTube tab was used last, so global
  // shortcuts reach it even while you're working in another tab.
  function reportActive() {
    try {
      chrome.runtime.sendMessage({ type: 'yt:active' }).catch(() => {});
    } catch { /* extension reloaded */ }
  }
  document.addEventListener('playing', (event) => { if (event.target === getVideo()) reportActive(); }, true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && getVideo()) reportActive(); });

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
    if (event.target !== getVideo()) return;
    applyAutoHD();
    prepareVideo();
    loadSegments();
  }, true);

  document.addEventListener('yt-navigate-finish', () => {
    watchPlayer();
    loadSegments();
    setTimeout(applyAutoHD, 800);
  });

  // ---- State snapshot for the popup ----------------------------------------------
  async function getState() {
    const video = getVideo();
    if (!video) return { ok: true, hasVideo: false };
    const player = (await callPlayer('getState')) || {};
    const baseVolume = Number.isFinite(player.volume) ? player.volume : Math.round(video.volume * 100);
    const muted = player.muted ?? video.muted;
    const id = currentVideoId();
    const loopState = loop.videoId === id ? loop : { a: null, b: null, enabled: false };
    return {
      ok: true,
      hasVideo: true,
      videoId: player.videoId || id || '',
      title: player.title || document.title.replace(/ - YouTube$/, ''),
      author: player.author || '',
      quality: player.quality || null,
      qualities: player.qualities || [],
      speed: adActive ? (desiredRate ?? 1) : silenceFast ? silenceNormalRate : video.playbackRate,
      volume: boostLevel > 1 ? Math.round(boostLevel * 100) : (muted && !adActive ? 0 : baseVolume),
      currentTime: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      paused: video.paused,
      theater: isTheater(),
      isWatch: location.pathname === '/watch',
      isShorts: isShorts(),
      pip: document.pictureInPictureElement === video,
      isAd: !!player.isAd,
      adsSkipped,
      loop: { a: loopState.a, b: loopState.b, enabled: loopState.enabled },
      repeat: video.loop,
      silenceFast,
      silenceBlocked: settings.silenceSkip && silenceBlocked,
      segmentStatus,
      segments: segments.map(({ start, end, category }) => ({ start, end, category })),
      filters: { ...filters }
    };
  }

  // ---- Settings ------------------------------------------------------------------
  chrome.storage.sync.get(settings, (stored) => {
    Object.assign(settings, stored);
    applyFocus();
    watchPlayer();
    applyAutoHD();
    prepareVideo();
    loadSegments();
    syncSilenceSkip();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (key in settings) settings[key] = newValue ?? settings[key];
    }
    if (changes.focus) applyFocus();
    if (changes.sponsorBlock || changes.sbCategories) loadSegments(true);
    if (changes.silenceSkip) syncSilenceSkip();
    if (changes.skipAds) {
      watchPlayer();
      onPlayerClassChange();
    }
    if (changes.autoHD) {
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
    setSpeed: async ({ speed }) => ({ ok: await setSpeed(Number(speed), { remember: true }) }),
    setVolume: ({ volume }) => setVolume(volume),
    setTheater: ({ value }) => ({ ok: setTheater(!!value) }),
    seek: ({ time }) => seekTo(Number(time)),
    seekBy: ({ delta }) => seekTo((getVideo()?.currentTime || 0) + Number(delta)),
    setLoop: (request) => setLoop(request),
    setRepeat: ({ value }) => {
      const video = getVideo();
      if (!video) return { ok: false };
      video.loop = !!value;
      return { ok: true, repeat: video.loop };
    },
    captureFrame,
    setFilters: (request) => setFilters(request),
    getChapters,
    getTranscript: ({ lang, kind }) => getTranscript({ lang, kind }),
    command: ({ name }) => runCommand(name),
    reloadSegments: async () => {
      await loadSegments(true);
      return { ok: true, status: segmentStatus };
    },
    flushStats: async () => {
      await flushStats();
      return { ok: true };
    },
    setPaused: ({ value }) => {
      const video = getVideo();
      if (!video) return { ok: false };
      if (value) video.pause();
      else video.play();
      return { ok: true, paused: !!value };
    },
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

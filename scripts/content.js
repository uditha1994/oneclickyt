// Isolated-world content script. Owns the message protocol with the popup,
// the volume-boost audio graph, and the background features: skip ads, auto HD,
// sticky / per-channel speed, resume, A–B loop, frame capture, focus mode,
// smart skipping, transcripts, per-video memory and the global shortcuts.
// Guarded so a second injection doesn't double-register.
// Versioned guard: if an older copy is still in this tab after an update, this one still starts.
if (!globalThis.__oneClickYTContent2) {
  globalThis.__oneClickYTContent2 = true;

  const settings = {
    skipAds: false,
    autoHD: false,
    resume: true,
    channelSpeed: false,
    focus: { recs: false, comments: false, shorts: false, endcards: false },
    sponsorBlock: false,
    sbCategories: ['sponsor', 'selfpromo', 'interaction'],
    silenceSkip: false,
    videoMemory: true,
    blockOn: true,
    blockButton: true,
    blockRules: [],
    blockComments: true,
    blockMinLength: 0, // seconds; suggestions shorter than this are hidden
    blockMaxAge: 0, // days; suggestions older than this are hidden
    focusSchedule: { on: false, days: [1, 2, 3, 4, 5], from: '09:00', to: '17:00' },
    hideWatched: 0, // 0 = off, 50 = half-watched or more, 90 = watched
    dailyGoal: 0, // minutes of watching a day; 0 = no goal
    goalAction: 'remind', // 'remind' or 'pause' when the goal is reached
    noteFrames: true // keep a small picture of the video with each note and bookmark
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
        window.removeEventListener('oneclickyt:response:2', onResponse);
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
        window.removeEventListener('oneclickyt:response:2', onResponse);
        resolve(message.result);
      }
      window.addEventListener('oneclickyt:response:2', onResponse);
      window.dispatchEvent(
        new CustomEvent('oneclickyt:request:2', { detail: JSON.stringify({ id, method, args }) })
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

    /* Content filter: hidden cards, the peek view, and the quick-hide button + menu. */
    html:not([data-ocyt-peek]) [data-ocyt-hide] { display: none !important; }
    html[data-ocyt-peek] [data-ocyt-hide] { opacity: .35; outline: 2px dashed #ff3b3f; outline-offset: -2px; border-radius: 12px; }
    /* Highlights: a warm ring around the thumbnail and a label with the matching word. */
    [data-ocyt-mark] { position: relative; }
    [data-ocyt-mark] :is(ytd-thumbnail, yt-thumbnail-view-model, a[class*="ContentImage"]) {
      outline: 3px solid #facc15 !important; outline-offset: 2px; border-radius: 12px;
    }
    [data-ocyt-mark]::after {
      content: "★ " attr(data-ocyt-mark); position: absolute; top: 8px; right: 8px; z-index: 5;
      max-width: 60%; padding: 3px 8px; border-radius: 999px; pointer-events: none;
      font: 700 11px/1.3 Roboto, system-ui, sans-serif; color: #1a1300; background: #facc15;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-shadow: 0 2px 8px rgb(0 0 0 / .3);
    }
    .ocyt-qh {
      position: fixed; z-index: 2300; display: grid; place-items: center;
      width: 30px; height: 30px; border-radius: 9px; border: 0; cursor: pointer;
      color: #fff; background: rgb(15 15 18 / .78); backdrop-filter: blur(6px);
      box-shadow: 0 4px 14px rgb(0 0 0 / .35); opacity: 0; scale: .9;
      transition: opacity .15s, scale .15s, background .15s; pointer-events: none;
    }
    .ocyt-qh.show { opacity: 1; scale: 1; pointer-events: auto; }
    .ocyt-qh:hover { background: #ff3b3f; }
    .ocyt-qh svg { width: 16px; height: 16px; }
    .ocyt-menu {
      position: fixed; z-index: 2301; box-sizing: border-box; width: min(300px, calc(100vw - 24px)); padding: 12px; border-radius: 14px;
      font: 400 13px/1.4 Roboto, system-ui, sans-serif; color: #f3f3f5;
      background: rgb(21 21 26 / .97); border: 1px solid #2a2a33; backdrop-filter: blur(10px);
      box-shadow: 0 18px 44px rgb(0 0 0 / .5); animation: ocyt-pop .16s ease-out;
    }
    @keyframes ocyt-pop { from { opacity: 0; translate: 0 -4px; } }
    .ocyt-menu *, .ocyt-menu *::before { box-sizing: border-box; }
    .ocyt-menu h4 { margin: 0 0 8px; font-size: 10.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #9696a3; }
    .ocyt-menu h4 + h4, .ocyt-menu .ocyt-row + h4 { margin-top: 12px; }
    .ocyt-menu .ocyt-row { display: flex; flex-direction: column; gap: 4px; }
    .ocyt-menu button.ocyt-opt {
      display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 0; border-radius: 9px;
      font: 500 13px/1.3 Roboto, system-ui, sans-serif; color: inherit; text-align: left; cursor: pointer; background: #1d1d24;
    }
    .ocyt-menu button.ocyt-opt:hover { background: #2a2a33; }
    .ocyt-menu button.ocyt-opt b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ocyt-menu button.ocyt-opt small { margin-left: auto; color: #9696a3; font-size: 11px; white-space: nowrap; }
    .ocyt-menu .ocyt-words { display: flex; flex-wrap: wrap; gap: 6px; }
    .ocyt-menu .ocyt-word {
      padding: 5px 10px; border-radius: 999px; border: 1px solid #2a2a33; cursor: pointer;
      font: 500 12px/1.2 Roboto, system-ui, sans-serif; color: #f3f3f5; background: none;
    }
    .ocyt-menu .ocyt-word:hover { border-color: #9696a3; }
    .ocyt-menu .ocyt-word[aria-pressed="true"] { color: #fff; border-color: transparent; background: #ff3b3f; }
    .ocyt-menu .ocyt-add { display: flex; gap: 6px; margin-top: 8px; }
    .ocyt-menu input {
      flex: 1; min-width: 0; height: 32px; padding: 0 10px; border-radius: 9px; border: 1px solid #2a2a33; outline: 0;
      font: 400 13px Roboto, system-ui, sans-serif; color: inherit; background: #0c0c0f;
    }
    .ocyt-menu input:focus { border-color: #ff3b3f; }
    .ocyt-menu .ocyt-go {
      height: 32px; padding: 0 12px; border: 0; border-radius: 9px; cursor: pointer;
      font: 600 12.5px Roboto, system-ui, sans-serif; color: #fff; background: #ff3b3f;
    }
    .ocyt-menu .ocyt-go:disabled { opacity: .4; cursor: default; }
    .ocyt-menu .ocyt-foot { margin-top: 10px; font-size: 11px; color: #6b6873; }
    .ocyt-page-toast {
      position: fixed; left: 50%; bottom: 28px; z-index: 2302; translate: -50% 0;
      display: flex; align-items: center; gap: 12px; padding: 9px 9px 9px 16px; border-radius: 12px;
      font: 500 13px/1.3 Roboto, system-ui, sans-serif; color: #fff;
      background: rgb(15 15 18 / .92); box-shadow: 0 10px 30px rgb(0 0 0 / .4);
      transition: opacity .2s, translate .2s;
    }
    .ocyt-page-toast[hidden] { display: flex !important; opacity: 0; translate: -50% 10px; pointer-events: none; }
    .ocyt-page-toast button {
      font: 600 12px/1 Roboto, system-ui, sans-serif; color: #fff; cursor: pointer;
      padding: 7px 10px; border: 0; border-radius: 7px; background: #ff3b3f;
    }

    /* Reading YouTube's own transcript panel (the fallback): keep it out of sight meanwhile. */
    html[data-ocyt-panel-read] ytd-engagement-panel-section-list-renderer { opacity: 0 !important; pointer-events: none !important; }

    /* While a transcript loads, captions switch on for a moment: keep them invisible. */
    html[data-ocyt-cc-quiet] .ytp-caption-window-container { opacity: 0 !important; }
  `;
  (document.head || document.documentElement).appendChild(style);

  // Focus mode, optionally only during a schedule (e.g. work hours). Re-checked every 30 s.
  function applyFocus() {
    const root = document.documentElement;
    const active = globalThis.OneClickSchedule?.isActive(settings.focusSchedule) ?? true;
    for (const key of ['recs', 'comments', 'shorts', 'endcards']) {
      root.toggleAttribute(`data-ocyt-${key}`, active && !!settings.focus?.[key]);
    }
  }
  setInterval(applyFocus, 30000);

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
  // Clips played back to back (a highlight reel), driven by the same loop timer.
  const reel = { clips: [], index: -1 };

  function syncLoopTimer() {
    clearInterval(loopTimer);
    loopTimer = null;
    if (loop.enabled && loop.a !== null && loop.b !== null && loop.b > loop.a) {
      loopTimer = setInterval(() => {
        const video = getVideo();
        if (!video || isAdShowing()) return;
        if (video.currentTime >= loop.b || video.ended) {
          if (reel.index >= 0) {
            advanceReel(video);
            return;
          }
          video.currentTime = loop.a;
          if (video.paused) video.play();
        }
      }, 100);
    }
  }

  function playReelClip(video, index) {
    const clip = reel.clips[index];
    reel.index = index;
    Object.assign(loop, { a: clip.t, b: clip.end, enabled: true, videoId: currentVideoId() });
    syncLoopTimer();
    video.currentTime = clip.t;
    if (video.paused) video.play();
    showOsd(`Clip ${index + 1}/${reel.clips.length}${clip.text ? ` · ${clip.text}` : ''}`);
  }

  function advanceReel(video) {
    if (reel.index + 1 < reel.clips.length) {
      playReelClip(video, reel.index + 1);
      return;
    }
    stopReel();
    video.pause();
    showOsd('End of clips');
  }

  function stopReel() {
    if (reel.index < 0) return;
    reel.index = -1;
    reel.clips = [];
    Object.assign(loop, { a: null, b: null, enabled: false });
    syncLoopTimer();
  }

  function playClips({ clips, start = 0 }) {
    const video = getVideo();
    const list = (clips || [])
      .filter((c) => Number.isFinite(c.t) && Number.isFinite(c.end) && c.end > c.t)
      .sort((x, y) => x.t - y.t);
    if (!video || !list.length) return { ok: false };
    reel.clips = list.map(({ t, end, text }) => ({ t, end, text: String(text || '').slice(0, 60) }));
    playReelClip(video, Math.min(Math.max(0, start), list.length - 1));
    return { ok: true, reel: { index: reel.index, total: reel.clips.length } };
  }

  function resetLoopFor(id) {
    if (loop.videoId === id) return;
    reel.index = -1;
    reel.clips = [];
    Object.assign(loop, { a: null, b: null, enabled: false, videoId: id });
    syncLoopTimer();
  }

  function setLoop({ a, b, enabled, clear }) {
    resetLoopFor(currentVideoId());
    stopReel(); // setting a loop by hand ends the clip reel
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

  // A small picture of the current frame for a note (320 px wide JPEG, about 15 KB), or null
  // during an ad, before the video has a picture, or when the frame can't be read.
  function noteFrame() {
    const video = getVideo();
    if (!video?.videoWidth || adActive || isAdShowing()) return null;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = Math.round((320 * video.videoHeight) / video.videoWidth);
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      return { src: canvas.toDataURL('image/jpeg', 0.72), t: video.currentTime };
    } catch {
      return null;
    }
  }

  // Frames live apart from notes (frames:<videoId> = { noteId: dataUrl }), on this computer only:
  // they're too big for sync storage.
  async function saveNoteFrame(videoId, noteId, src) {
    const key = `frames:${videoId}`;
    const frames = (await chrome.storage.local.get(key))[key] || {};
    frames[noteId] = src;
    await chrome.storage.local.set({ [key]: frames });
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
      watchTime.pending += dt;
      logWatch(dt);
      if (Math.floor(now / 5000) !== Math.floor((now - dt * 1000) / 5000)) checkGoal(video);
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
  setInterval(flushWatchTime, 15000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushWatchTime(); });
  window.addEventListener('pagehide', () => { flushWatchTime(); });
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

  // ---- Content filter: hide channels, topics and single videos everywhere ---------------------
  // Rules live in sync storage ({ id, type: 'channel'|'keyword'|'video', value, name }), so
  // they follow you to other computers. Cards are matched by title, channel name or handle,
  // and video id, then hidden with an attribute (YouTube's own markup is never removed).
  const CARD_SELECTOR = [
    'ytd-rich-item-renderer', 'ytd-video-renderer', 'ytd-compact-video-renderer', 'ytd-grid-video-renderer',
    'yt-lockup-view-model', 'ytm-shorts-lockup-view-model', 'ytd-reel-item-renderer'
  ].join(',');
  const HOST_SELECTOR = 'ytd-rich-item-renderer, ytm-shorts-lockup-view-model-v2';
  const fold = (text) => (text || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const filterState = { matchers: [], highlights: [], signatures: new WeakMap(), version: 0, hiddenHere: new Map(), stats: { ids: new Set(), rules: {}, comments: 0 } };

  function buildMatchers() {
    filterState.version += 1;
    const rules = settings.blockRules || [];
    filterState.highlights = rules.filter((rule) => rule.type === 'highlight').map((rule) => {
      // A highlight is a word or phrase, or an @channel.
      const value = String(rule.value || '');
      if (value.startsWith('@')) {
        const handle = value.toLowerCase();
        return { rule, test: (card) => card.handle === handle || fold(card.channel) === fold(rule.name || value.slice(1)) };
      }
      const words = fold(value).split(' ').map(escapeRegExp).join('\\s+');
      const pattern = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${words}(?![\\p{L}\\p{M}\\p{N}])`, 'iu');
      return { rule, test: (card) => pattern.test(fold(card.title)) || fold(card.channel) === fold(value) };
    });
    filterState.matchers = rules.filter((rule) => rule.type !== 'highlight').map((rule) => {
      if (rule.type === 'keyword') {
        // Whole words in any script: letters, combining marks and digits form a word.
        const words = fold(rule.value).split(' ').map(escapeRegExp).join('\\s+');
        const pattern = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${words}(?![\\p{L}\\p{M}\\p{N}])`, 'iu');
        return { rule, test: (card) => pattern.test(fold(card.title)) };
      }
      if (rule.type === 'channel') {
        const handle = (rule.value || '').startsWith('@') ? rule.value.toLowerCase() : '';
        const name = fold(rule.name || (handle ? '' : rule.value));
        return { rule, test: (card) => (handle && card.handle === handle) || (!!name && fold(card.channel) === name) };
      }
      return { rule, test: (card) => card.id === rule.value };
    });
  }

  function decodeHandle(href) {
    const raw = href?.match(/^\/(@[^/?#]+)/)?.[1] || '';
    try { return decodeURIComponent(raw).toLowerCase(); } catch { return raw.toLowerCase(); }
  }

  // "12:34" or "1:02:03" → seconds.
  function parseDuration(text) {
    const value = (text || '').trim();
    if (!/^(\d{1,2}:)?\d{1,2}:\d{2}$/.test(value)) return null;
    return value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
  }

  // "3w ago", "2 months ago", "Streamed 1 year ago" → days. English UI only.
  const AGE_UNITS = [
    [/^(mo|months?)$/, 30.4], [/^(y|yrs?|years?)$/, 365], [/^(w|wks?|weeks?)$/, 7], [/^(d|days?)$/, 1],
    [/^(h|hrs?|hours?)$/, 1 / 24], [/^(m|mins?|minutes?)$/, 1 / 1440], [/^(s|secs?|seconds?)$/, 1 / 86400]
  ];
  function parseAge(text) {
    const match = (text || '').match(/(\d+)\s*([a-z]+)\s+ago\b/i);
    if (!match) return null;
    const unit = AGE_UNITS.find(([pattern]) => pattern.test(match[2].toLowerCase()));
    return unit ? Number(match[1]) * unit[1] : null;
  }

  function cardTiming(el) {
    let duration = null;
    for (const badge of el.querySelectorAll('yt-thumbnail-badge-view-model, badge-shape, ytd-thumbnail-overlay-time-status-renderer')) {
      duration = parseDuration(badge.textContent);
      if (duration !== null) break;
    }
    let ageDays = null;
    for (const meta of el.querySelectorAll('[class*="MetadataText"], #metadata-line span, .inline-metadata-item')) {
      ageDays = parseAge(meta.textContent);
      if (ageDays !== null) break;
    }
    return { duration, ageDays };
  }

  function cardInfo(el) {
    const link = el.querySelector('a[href^="/watch?v="], a[href^="/shorts/"]');
    const href = link?.getAttribute('href') || '';
    const id = (href.match(/[?&]v=([\w-]{11})/) || href.match(/\/shorts\/([\w-]{11})/))?.[1] || '';
    const titleEl = el.querySelector('#video-title, [class*="MetadataViewModelTitle"], [class*="metadata-view-model__title"], h3 a[title], h3');
    const title = (titleEl?.getAttribute('title') || titleEl?.textContent || link?.title || '').trim();
    const channelLink = el.querySelector('ytd-channel-name a, a[href^="/@"]');
    const handle = decodeHandle(channelLink?.getAttribute('href'));
    const channelEl = el.querySelector('ytd-channel-name #text, ytd-channel-name a, [class*="MetadataRow"] [class*="MetadataText"], [class*="metadata-row"] [class*="metadata-text"]');
    const channel = (channelEl?.textContent || '').trim();
    return { id, title, channel, handle, isShort: href.startsWith('/shorts/'), progress: youtubeProgress(el), ...cardTiming(el) };
  }

  // ---- How much of each video you've watched ----------------------------------------------
  // YouTube's red progress bar (when signed in), plus OneClickYT's own record of every video
  // played in this browser. The record is written only when a 10 % step is crossed.
  const WATCHED_LIMIT = 3000;
  let watched = {}; // videoId -> percent (0–100)
  chrome.storage.local.get('watchedPct').then(({ watchedPct = {} }) => { watched = watchedPct; scheduleScan(); });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.watchedPct) {
      watched = changes.watchedPct.newValue || {};
      if (settings.hideWatched) {
        filterState.version += 1;
        scheduleScan();
      }
    }
  });

  let watchedSaving = null;
  function recordWatched() {
    const video = getVideo();
    const id = currentVideoId();
    if (!video || !id || isAdShowing() || !(video.duration > 0)) return;
    const percent = Math.min(100, Math.round((video.currentTime / video.duration) * 100));
    const step = (p) => Math.floor(p / 10);
    if (step(percent) <= step(watched[id] ?? -10)) return;
    watched[id] = percent;
    clearTimeout(watchedSaving);
    watchedSaving = setTimeout(async () => {
      const { watchedPct = {} } = await chrome.storage.local.get('watchedPct');
      // Keep the most recent entries (object insertion order).
      delete watchedPct[id];
      watchedPct[id] = Math.max(percent, watched[id] || 0);
      const ids = Object.keys(watchedPct);
      if (ids.length > WATCHED_LIMIT) ids.slice(0, ids.length - WATCHED_LIMIT).forEach((old) => delete watchedPct[old]);
      chrome.storage.local.set({ watchedPct });
    }, 1000);
  }
  document.addEventListener('timeupdate', (event) => { if (event.target === getVideo()) recordWatched(); }, true);

  function youtubeProgress(el) {
    const bar = el.querySelector('ytd-thumbnail-overlay-resume-playback-renderer #progress, [class*="ProgressBarSegment"], [class*="progress-bar-segment"]');
    const width = bar?.style?.width || '';
    return width.endsWith('%') ? Number.parseFloat(width) : null;
  }

  // Length and age limits apply to suggestions (home feed and the watch sidebar), not to search.
  const onSuggestions = () => location.pathname === '/' || location.pathname === '/watch' || location.pathname.startsWith('/feed/');
  const LENGTH_RULE = { id: 'length' };
  const AGE_RULE = { id: 'age' };
  const WATCHED_RULE = { id: 'watched' };
  function timingHit(card) {
    if (!onSuggestions()) return null;
    if (settings.hideWatched > 0 && Math.max(card.progress ?? 0, watched[card.id] ?? 0) >= settings.hideWatched) return { rule: WATCHED_RULE };
    if (settings.blockMinLength > 0 && card.duration !== null && card.duration < settings.blockMinLength) return { rule: LENGTH_RULE };
    if (settings.blockMaxAge > 0 && card.ageDays !== null && card.ageDays > settings.blockMaxAge) return { rule: AGE_RULE };
    return null;
  }

  // Pages you open on purpose (a channel, a playlist) are left alone.
  const filterPaused = () => !settings.blockOn || /^\/(@|channel\/|c\/|user\/|playlist)/.test(location.pathname);

  function scanCards() {
    scanTimer = null;
    const hasTiming = settings.blockMinLength > 0 || settings.blockMaxAge > 0 || settings.hideWatched > 0;
    const paused = filterPaused() || (!filterState.matchers.length && !hasTiming && !filterState.highlights.length);
    // Nothing to filter: clear what's left from earlier and skip the card walk. YouTube changes
    // the page constantly, so this keeps an unused filter close to free.
    if (paused) {
      for (const node of document.querySelectorAll('[data-ocyt-hide], [data-ocyt-mark]')) {
        node.removeAttribute('data-ocyt-hide');
        node.removeAttribute('data-ocyt-mark');
      }
      return;
    }
    const seen = new Set();
    for (const el of document.querySelectorAll(CARD_SELECTOR)) {
      // Nested matches (a lockup inside a rich item) are handled by the outer card.
      if (el.parentElement?.closest(CARD_SELECTOR)) continue;
      const host = el.closest(HOST_SELECTOR) || el;
      if (seen.has(host)) continue;
      seen.add(host);
      const card = cardInfo(el);
      // YouTube recycles card elements: re-check whenever the content changes.
      const signature = `${filterState.version}|${card.id}|${card.title}|${card.channel}|${card.handle}|${card.duration}|${card.ageDays}|${card.progress}|${location.pathname}`;
      if (filterState.signatures.get(host) === signature) continue;
      filterState.signatures.set(host, signature);
      const hit = (card.title || card.id ? filterState.matchers.find((m) => m.test(card)) : null) || timingHit(card);
      // Highlights: only on cards that stay visible.
      const mark = !hit && card.title ? filterState.highlights.find((m) => m.test(card)) : null;
      if (mark) host.setAttribute('data-ocyt-mark', mark.rule.name || mark.rule.value);
      else if (host.hasAttribute('data-ocyt-mark')) host.removeAttribute('data-ocyt-mark');
      if (hit) {
        host.setAttribute('data-ocyt-hide', hit.rule.id);
        if (card.id && !filterState.stats.ids.has(card.id)) {
          filterState.stats.ids.add(card.id);
          filterState.stats.rules[hit.rule.id] = (filterState.stats.rules[hit.rule.id] || 0) + 1;
        }
      } else if (host.hasAttribute('data-ocyt-hide')) {
        host.removeAttribute('data-ocyt-hide');
      }
    }
    scanComments();
  }

  // Comments: the same words hide a comment, and a channel rule with an @handle hides
  // that person's comments. A matching top comment hides its whole thread.
  function scanComments() {
    const active = settings.blockComments && !filterPaused() && filterState.matchers.length > 0;
    for (const comment of document.querySelectorAll('ytd-comment-view-model, ytd-comment-renderer')) {
      const reply = !!comment.closest('ytd-comment-replies-renderer');
      const host = reply ? comment : comment.closest('ytd-comment-thread-renderer') || comment;
      if (!active) {
        if (host.hasAttribute('data-ocyt-hide')) host.removeAttribute('data-ocyt-hide');
        continue;
      }
      const author = comment.querySelector('#author-text');
      const text = (comment.querySelector('#content-text')?.textContent || '').trim();
      const handle = decodeHandle(author?.getAttribute('href'));
      const signature = `${filterState.version}|c|${handle}|${text}`;
      if (filterState.signatures.get(comment) === signature) continue;
      filterState.signatures.set(comment, signature);
      const probe = { id: '', title: text, channel: '', handle };
      const hit = text || handle ? filterState.matchers.find((m) => m.rule.type !== 'video' && m.test(probe)) : null;
      if (hit) {
        host.setAttribute('data-ocyt-hide', hit.rule.id);
        filterState.stats.comments += 1;
        filterState.stats.rules[hit.rule.id] = (filterState.stats.rules[hit.rule.id] || 0) + 1;
      } else if (host.hasAttribute('data-ocyt-hide')) {
        // Only a thread's own top comment touches the thread; replies flag themselves.
        host.removeAttribute('data-ocyt-hide');
      }
    }
  }

  let scanTimer = null;
  const scheduleScan = () => { scanTimer ??= setTimeout(scanCards, 150); };
  new MutationObserver(scheduleScan).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('yt-navigate-finish', scheduleScan);

  const hiddenOnPage = () => document.querySelectorAll('[data-ocyt-hide]:not(ytd-comment-thread-renderer, ytd-comment-view-model, ytd-comment-renderer)').length;
  const markedOnPage = () => document.querySelectorAll('[data-ocyt-mark]').length;
  const hiddenComments = () => document.querySelectorAll('ytd-comment-thread-renderer[data-ocyt-hide], ytd-comment-replies-renderer [data-ocyt-hide]').length;

  // Daily count of hidden videos (each video once), and how often each rule matched.
  async function flushFilterStats() {
    const { ids, rules, comments } = filterState.stats;
    if (!ids.size && !comments) return;
    const count = ids.size;
    const perRule = { ...rules };
    filterState.stats = { ids: new Set(), rules: {}, comments: 0 };
    const { blockStats = {} } = await chrome.storage.local.get('blockStats');
    const fresh = blockStats.day !== today();
    const byRule = blockStats.byRule || {};
    for (const [rule, n] of Object.entries(perRule)) byRule[rule] = (byRule[rule] || 0) + n;
    await chrome.storage.local.set({
      blockStats: {
        day: today(),
        today: (fresh ? 0 : blockStats.today || 0) + count,
        comments: (fresh ? 0 : blockStats.comments || 0) + comments,
        total: (blockStats.total || 0) + count,
        byRule
      }
    });
  }
  setInterval(flushFilterStats, 10000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushFilterStats(); });

  // The same channel can come with a handle (home, search) or only a name (sidebar).
  const sameRule = (a, b) => a.type === b.type && (fold(a.value) === fold(b.value)
    || (a.type === 'channel' && !!fold(a.name) && fold(a.name) === fold(b.name)));

  async function addRules(newRules) {
    const { blockRules = [] } = await chrome.storage.sync.get({ blockRules: [] });
    const added = newRules
      .filter((r) => r.value && !blockRules.some((known) => sameRule(known, r)))
      .map((r) => ({ id: crypto.randomUUID().slice(0, 8), at: Date.now(), ...r }));
    if (!added.length) return [];
    const next = [...blockRules, ...added];
    settings.blockRules = next;
    buildMatchers();
    scanCards();
    await chrome.storage.sync.set({ blockRules: next });
    return added;
  }

  async function removeRules(ids) {
    const { blockRules = [] } = await chrome.storage.sync.get({ blockRules: [] });
    const next = blockRules.filter((r) => !ids.includes(r.id));
    settings.blockRules = next;
    buildMatchers();
    scanCards();
    await chrome.storage.sync.set({ blockRules: next });
  }

  // ---- Quick hide: a small button on the card under the pointer ------------------------------
  const STOP_WORDS = new Set(('a an and are as at be but by for from has have how i if in into is it its me my no not of on or our ' +
    'so than that the their them then there these they this to too up us was we what when where which who why will with ' +
    'you your vs ft feat official video full new best top part ep episode').split(' '));
  // Built with DOM calls: YouTube enforces Trusted Types, which rejects innerHTML.
  function hideIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.2');
    svg.setAttribute('stroke-linecap', 'round');
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '8.5');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M6 18 18 6');
    svg.append(circle, path);
    return svg;
  }
  let qhButton = null;
  let qhCard = null;
  let qhMenu = null;
  let qhHideTimer = null;

  function titleWords(title) {
    const words = fold(title).split(/[^\p{L}\p{M}\p{N}']+/u)
      .map((w) => w.replace(/^'+|'+$/g, ''))
      .filter((w) => w && !STOP_WORDS.has(w) && !/^\d+$/.test(w) && (w.length >= 3 || /[^\x00-\x7f]/.test(w)));
    return [...new Set(words)].slice(0, 10);
  }

  function thumbRect(el) {
    const thumb = el.querySelector('ytd-thumbnail, yt-thumbnail-view-model, a#thumbnail, [class*="ContentImage"], img') || el;
    return thumb.getBoundingClientRect();
  }

  function placeQuickHide(el) {
    if (!qhButton) {
      qhButton = document.createElement('button');
      qhButton.type = 'button';
      qhButton.className = 'ocyt-qh';
      qhButton.title = 'Hide with OneClickYT';
      qhButton.setAttribute('aria-label', 'Hide this channel or topic');
      qhButton.append(hideIcon());
      qhButton.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (qhCard) openQuickMenu(qhCard);
      });
      qhButton.addEventListener('mouseenter', () => clearTimeout(qhHideTimer));
      document.documentElement.appendChild(qhButton);
    }
    const rect = thumbRect(el);
    if (rect.width < 80) return;
    qhCard = el;
    qhButton.style.left = `${Math.round(rect.left + 8)}px`;
    qhButton.style.top = `${Math.round(rect.top + 8)}px`;
    qhButton.classList.add('show');
  }

  function hideQuickHide() {
    qhButton?.classList.remove('show');
  }

  document.addEventListener('mouseover', (event) => {
    if (!settings.blockOn || !settings.blockButton || qhMenu) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('.ocyt-qh')) return;
    let el = target.closest(CARD_SELECTOR);
    while (el?.parentElement?.closest(CARD_SELECTOR)) el = el.parentElement.closest(CARD_SELECTOR);
    if (!el || filterPaused()) {
      clearTimeout(qhHideTimer);
      qhHideTimer = setTimeout(hideQuickHide, 250);
      return;
    }
    clearTimeout(qhHideTimer);
    if (el !== qhCard || !qhButton?.classList.contains('show')) placeQuickHide(el);
  }, { passive: true });
  window.addEventListener('scroll', () => { if (!qhMenu) hideQuickHide(); }, { passive: true, capture: true });

  function closeQuickMenu() {
    qhMenu?.remove();
    qhMenu = null;
  }

  function option(label, detail, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ocyt-opt';
    const strong = document.createElement('b');
    strong.textContent = label;
    button.append(strong);
    if (detail) {
      const small = document.createElement('small');
      small.textContent = detail;
      button.append(small);
    }
    button.addEventListener('click', onClick);
    return button;
  }

  function heading(text) {
    const h = document.createElement('h4');
    h.textContent = text;
    return h;
  }

  function openQuickMenu(el) {
    closeQuickMenu();
    const card = cardInfo(el);
    const menu = document.createElement('div');
    menu.className = 'ocyt-menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', 'Hide from YouTube');

    const hideWith = async (rules, message) => {
      closeQuickMenu();
      hideQuickHide();
      const added = await addRules(rules);
      if (!added.length) return;
      showPageToast(`${message} · ${hiddenOnPage()} hidden on this page`, 'Undo', () => removeRules(added.map((r) => r.id)));
    };

    menu.append(heading('Hide or highlight'));
    const row = document.createElement('div');
    row.className = 'ocyt-row';
    if (card.channel || card.handle) {
      row.append(option(`Channel: ${card.channel || card.handle}`, 'everywhere', () =>
        hideWith([{ type: 'channel', value: card.handle || card.channel, name: card.channel || card.handle }], `Hiding ${card.channel || card.handle}`)));
    }
    if (card.channel || card.handle) {
      const name = card.channel || card.handle;
      row.append(option(`★ Highlight ${name}`, 'instead', () =>
        hideWith([{ type: 'highlight', value: card.handle || name, name }], `Highlighting ${name}`)));
    }
    if (card.id) {
      row.append(option('Just this video', '', () =>
        hideWith([{ type: 'video', value: card.id, name: card.title.slice(0, 120) }], 'Video hidden')));
    }
    menu.append(row);

    // Topics: pick words from the title (or type your own) to hide every video about them.
    menu.append(heading('Hide videos about…'));
    const words = document.createElement('div');
    words.className = 'ocyt-words';
    const picked = new Set();
    const add = document.createElement('div');
    add.className = 'ocyt-add';
    const input = document.createElement('input');
    input.placeholder = 'or type a word or phrase';
    input.setAttribute('aria-label', 'Word or phrase to hide');
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'ocyt-go';
    const refresh = () => {
      const count = picked.size + (input.value.trim() ? 1 : 0);
      go.textContent = count ? `Hide ${count}` : 'Hide';
      go.disabled = !count;
    };
    for (const word of titleWords(card.title)) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ocyt-word';
      chip.textContent = word;
      chip.setAttribute('aria-pressed', 'false');
      chip.addEventListener('click', () => {
        if (picked.has(word)) picked.delete(word);
        else picked.add(word);
        chip.setAttribute('aria-pressed', String(picked.has(word)));
        refresh();
      });
      words.append(chip);
    }
    const submit = () => {
      const list = [...picked];
      if (input.value.trim()) list.push(input.value.trim());
      if (!list.length) return;
      hideWith(list.map((value) => ({ type: 'keyword', value })),
        list.length === 1 ? `Hiding videos about “${list[0]}”` : `Hiding ${list.length} topics`);
    };
    input.addEventListener('input', refresh);
    input.addEventListener('keydown', (event) => {
      event.stopPropagation(); // keep YouTube's shortcuts out of the way while typing
      if (event.key === 'Enter') submit();
      if (event.key === 'Escape') closeQuickMenu();
    });
    go.addEventListener('click', submit);
    add.append(input, go);
    if (words.childElementCount) menu.append(words);
    menu.append(add);
    const foot = document.createElement('p');
    foot.className = 'ocyt-foot';
    foot.textContent = 'Undo any time from the OneClickYT popup → Smart → Hidden.';
    menu.append(foot);
    refresh();

    document.documentElement.appendChild(menu);
    qhMenu = menu;
    const rect = thumbRect(el);
    const width = menu.offsetWidth;
    const left = Math.min(window.innerWidth - width - 12, Math.max(12, rect.left + 8));
    const top = Math.min(window.innerHeight - menu.offsetHeight - 12, Math.max(12, rect.top + 44));
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.querySelector('button')?.focus();
  }

  document.addEventListener('pointerdown', (event) => {
    if (!qhMenu) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest('.ocyt-menu, .ocyt-qh')) closeQuickMenu();
  }, true);
  document.addEventListener('keydown', (event) => {
    if (qhMenu && event.key === 'Escape') closeQuickMenu();
  }, true);
  window.addEventListener('scroll', () => { if (qhMenu) closeQuickMenu(); }, { passive: true });

  let pageToastTimer = null;
  function showPageToast(text, actionLabel, onAction) {
    let toast = document.querySelector('.ocyt-page-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'ocyt-page-toast';
      toast.setAttribute('role', 'status');
      toast.hidden = true;
      document.documentElement.appendChild(toast);
    }
    const label = document.createElement('span');
    label.textContent = text;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = actionLabel;
    button.addEventListener('click', () => {
      onAction();
      toast.hidden = true;
    });
    toast.replaceChildren(label, button);
    requestAnimationFrame(() => { toast.hidden = false; });
    clearTimeout(pageToastTimer);
    pageToastTimer = setTimeout(() => { toast.hidden = true; }, 7000);
  }

  function setPeek(on) {
    document.documentElement.toggleAttribute('data-ocyt-peek', !!on);
    return { ok: true, peek: !!on };
  }

  // The channel of the video being watched, for "hide this channel" in the popup.
  function watchChannel() {
    const link = document.querySelector('ytd-watch-metadata ytd-channel-name a, #owner ytd-channel-name a');
    return {
      handle: decodeHandle(link?.getAttribute('href')),
      name: (link?.textContent || '').trim()
    };
  }

  // ---- Playlist planner ----------------------------------------------------------------------
  // Reads the playlist on screen: the panel next to a video, or a playlist page.
  function badgeSeconds(el) {
    for (const badge of el.querySelectorAll('ytd-thumbnail-overlay-time-status-renderer, yt-thumbnail-badge-view-model, badge-shape')) {
      const match = badge.textContent.match(/\b(?:\d{1,2}:)?\d{1,2}:\d{2}\b/);
      if (match) return parseDuration(match[0]);
    }
    return null;
  }

  const idFromHref = (href) => (href || '').match(/[?&]v=([\w-]{11})/)?.[1] || '';

  function getPlaylist() {
    const list = new URLSearchParams(location.search).get('list');
    if (!list) return { ok: true, playlist: null };
    let rows = [];
    let title = '';
    let total = 0;
    let position = 0;
    if (location.pathname === '/watch') {
      const panel = [...document.querySelectorAll('ytd-playlist-panel-renderer')].find((p) => p.querySelector('ytd-playlist-panel-video-renderer'));
      if (!panel) return { ok: true, playlist: null };
      rows = [...panel.querySelectorAll('ytd-playlist-panel-video-renderer')];
      title = (panel.querySelector('#header-description h3, .title')?.textContent || '').trim();
      // "3 / 10" lives in .index-message; YouTube renders it twice, so read one element only.
      const counter = (panel.querySelector('span.index-message, .index-message')?.textContent || '').match(/(\d+)\s*\/\s*([\d,]+)/);
      position = counter ? Number(counter[1]) : 0;
      total = counter ? Number(counter[2].replace(/,/g, '')) : rows.length;
    } else if (location.pathname === '/playlist') {
      const browse = document.querySelector('ytd-browse[page-subtype="playlist"]') || document;
      rows = [...browse.querySelectorAll('ytd-playlist-video-renderer, yt-lockup-view-model')]
        .filter((row) => row.querySelector('a[href*="list="]'));
      const header = browse.querySelector('ytd-playlist-header-renderer, yt-page-header-view-model');
      title = (header?.querySelector('h1')?.textContent || document.title.replace(/ - YouTube$/, '')).trim();
      const count = (header?.textContent || '').match(/([\d,]+)\s+videos?/i);
      total = count ? Number(count[1].replace(/,/g, '')) : rows.length;
    } else {
      return { ok: true, playlist: null };
    }
    const items = rows.map((row) => {
      const link = row.querySelector('a#wc-endpoint, a#video-title, a[href*="/watch?v="]');
      const id = idFromHref(link?.getAttribute('href'));
      return {
        id,
        title: (row.querySelector('#video-title, h3')?.textContent || '').trim().slice(0, 120),
        duration: badgeSeconds(row),
        watched: Math.max(youtubeProgress(row) ?? 0, watched[id] ?? 0),
        current: row.hasAttribute('selected') || (id && id === currentVideoId() && location.pathname === '/watch')
      };
    });
    if (!position) position = items.findIndex((item) => item.current) + 1;
    return { ok: true, playlist: { id: list, title, total: Math.max(total, items.length), position, items } };
  }

  function openPlaylistItem(index) {
    const rows = location.pathname === '/watch'
      ? document.querySelectorAll('ytd-playlist-panel-renderer ytd-playlist-panel-video-renderer')
      : [...document.querySelectorAll('ytd-playlist-video-renderer, yt-lockup-view-model')].filter((row) => row.querySelector('a[href*="list="]'));
    const link = rows[index]?.querySelector('a#wc-endpoint, a#video-title, a[href*="/watch?v="]');
    if (!link) return { ok: false };
    link.click(); // YouTube's own in-page navigation
    return { ok: true };
  }

  // ---- Daily watch time and goal ---------------------------------------------------------------
  // Wall-clock time while a video plays (ads excluded), per day for the last 30 days.
  const watchTime = { pending: 0, today: 0, day: today(), nextReminder: 0, videos: {} };

  // Per-video watch time (title and channel), for the weekly report.
  function logWatch(dt) {
    const id = currentVideoId();
    if (!id) return;
    let entry = watchTime.videos[id];
    if (!entry) {
      entry = { s: 0, t: '', c: '' };
      watchTime.videos[id] = entry;
    }
    entry.s += dt;
    if (!entry.t) entry.t = document.title.replace(/^\(\d+\)\s*/, '').replace(/ - YouTube$/, '').slice(0, 140);
    if (!entry.c) entry.c = watchChannel().name || '';
  }
  chrome.storage.local.get(['watchTime', 'goalReminder']).then(({ watchTime: stored = {}, goalReminder = {} }) => {
    watchTime.today = stored.days?.[today()] || 0;
    if (goalReminder.day === today()) watchTime.nextReminder = goalReminder.next || 0;
  });

  async function flushWatchTime() {
    const seconds = watchTime.pending;
    if (seconds < 1) return;
    watchTime.pending = 0;
    const videos = watchTime.videos;
    watchTime.videos = {};
    flushWatchLog(videos);
    const { watchTime: stored = {} } = await chrome.storage.local.get('watchTime');
    const days = stored.days || {};
    days[today()] = (days[today()] || 0) + seconds;
    const keep = new Set(Object.keys(days).sort().slice(-30));
    for (const day of Object.keys(days)) if (!keep.has(day)) delete days[day];
    watchTime.today = days[today()];
    await chrome.storage.local.set({ watchTime: { days } });
  }

  async function flushWatchLog(videos) {
    const entries = Object.entries(videos).filter(([, v]) => v.s >= 1);
    if (!entries.length) return;
    const { watchLog = {} } = await chrome.storage.local.get('watchLog');
    const day = (watchLog[today()] ||= { videos: {} });
    for (const [id, v] of entries) {
      const known = day.videos[id] || { s: 0, t: v.t, c: v.c };
      day.videos[id] = { s: Math.round(known.s + v.s), t: v.t || known.t, c: v.c || known.c };
    }
    for (const key of Object.keys(watchLog).sort().slice(0, -30)) delete watchLog[key];
    await chrome.storage.local.set({ watchLog });
  }

  const formatMinutes = (seconds) => {
    const m = Math.round(seconds / 60);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
  };

  function checkGoal(video) {
    if (watchTime.day !== today()) Object.assign(watchTime, { day: today(), today: 0, nextReminder: 0 });
    const goal = (settings.dailyGoal || 0) * 60;
    if (!goal) return;
    const total = watchTime.today + watchTime.pending;
    const due = Math.max(goal, watchTime.nextReminder);
    if (total < due) return;
    // Remind at the goal, then every 30 minutes after it.
    watchTime.nextReminder = due + 30 * 60;
    chrome.storage.local.set({ goalReminder: { day: today(), next: watchTime.nextReminder } });
    if (settings.goalAction === 'pause') {
      video.pause();
      showPlayerToast(`Paused · you’ve watched ${formatMinutes(total)} today (goal ${formatMinutes(goal)})`, 'Keep watching', () => video.play());
    } else {
      showPlayerToast(`You’ve watched ${formatMinutes(total)} today · your goal is ${formatMinutes(goal)}`, 'Pause', () => video.pause());
    }
  }

  // ---- Shadowing practice: listen to one line, then say it yourself, a few times ----------------
  // Each phase change is also sent to the popup (`shadow:phase`), which shows the practice card
  // and, with the speaking check on, listens to you during your turn.
  const shadow = { timer: null, wait: null };
  const tellPhase = (phase, extra = {}) => {
    try {
      chrome.runtime.sendMessage({ type: 'shadow:phase', phase, round: shadow.times - shadow.left + (phase === 'listen' ? 1 : 0), times: shadow.times, ...extra })
        .catch(() => {});
    } catch { /* extension reloaded */ }
  };

  function stopShadow({ restore = true, quiet = false } = {}) {
    clearInterval(shadow.timer);
    clearTimeout(shadow.wait);
    const video = getVideo();
    if (restore && shadow.active && video) setRateQuietly(video, shadow.original);
    if (shadow.active && !quiet) tellPhase('stopped');
    shadow.active = false;
  }

  function shadowLine({ start, end, times = 3, rate = 0.75, speakMs }) {
    stopShadow({ quiet: true });
    const video = getVideo();
    if (!video || !(end > start)) return { ok: false };
    Object.assign(shadow, {
      active: true, start, end, times, left: times, rate,
      original: silenceFast ? silenceNormalRate : video.playbackRate, phase: 'listen'
    });
    // Time to speak: the line's own length at normal speed, plus a moment (longer when checked).
    const turn = Number(speakMs) > 0 ? Math.min(30000, Number(speakMs)) : (end - start) * 1000 + 900;
    const listen = () => {
      shadow.phase = 'listen';
      setRateQuietly(video, rate);
      video.currentTime = start;
      video.play().catch(() => {});
      showOsd(`Listen · ${times - shadow.left + 1}/${times}`);
      tellPhase('listen', { ms: Math.round(((end - start) / rate) * 1000) });
    };
    listen();
    shadow.timer = setInterval(() => {
      if (!shadow.active || shadow.phase !== 'listen') return;
      const t = video.currentTime;
      // You moved the video yourself: stop practising.
      if (t < start - 1 || t > end + 2) {
        stopShadow();
        return;
      }
      if (t < end) return;
      video.pause();
      shadow.left -= 1;
      shadow.phase = 'speak';
      showOsd(shadow.left > 0 ? 'Your turn — say it out loud' : 'Your turn — last time');
      tellPhase('speak', { ms: turn });
      shadow.wait = setTimeout(() => {
        if (!shadow.active) return;
        if (shadow.left > 0) {
          listen();
        } else {
          stopShadow({ quiet: true });
          tellPhase('done');
          showOsd('Nice — done');
        }
      }, turn);
    }, 80);
    return { ok: true };
  }

  // ---- Transcript ---------------------------------------------------------------------------
  const transcriptCache = new Map(); // `${videoId}|${lang}|${kind}` -> result

  // Fallback: YouTube's own "Show transcript" panel. It is opened out of sight, read and closed
  // again, unless it was already open. Works even when the caption request can't be reused.
  const SEGMENT_SELECTOR = 'transcript-segment-view-model, ytd-transcript-segment-renderer';
  async function transcriptFromPanel() {
    const readSegments = () => [...document.querySelectorAll(SEGMENT_SELECTOR)].map((segment) => {
      const stamp = segment.querySelector('[class*="SegmentViewModelTimestamp"]:not([class*="A11y"]), .segment-timestamp');
      const text = segment.querySelector('.segment-text, span.ytAttributedStringHost, yt-formatted-string');
      const parts = (stamp?.textContent || '').trim().split(':').map(Number);
      return {
        start: parts.some(Number.isNaN) ? NaN : parts.reduce((total, part) => total * 60 + part, 0),
        text: (text?.textContent || '').replace(/\s+/g, ' ').trim()
      };
    }).filter((line) => Number.isFinite(line.start) && line.text);

    const already = readSegments();
    if (already.length) return already;
    const root = document.documentElement;
    let button = document.querySelector('ytd-video-description-transcript-section-renderer button, button[aria-label="Show transcript"]');
    let expanded = false;
    if (!button) {
      const expand = document.querySelector('ytd-watch-metadata #description #expand, ytd-text-inline-expander #expand');
      if (expand) {
        expand.click();
        expanded = true;
        await sleep(400);
        button = document.querySelector('ytd-video-description-transcript-section-renderer button, button[aria-label="Show transcript"]');
      }
    }
    if (!button) return [];
    root.setAttribute('data-ocyt-panel-read', '');
    try {
      button.click();
      for (let waited = 0; waited < 8000 && !document.querySelector(SEGMENT_SELECTOR); waited += 200) await sleep(200);
      await sleep(300); // let the list finish rendering
      return readSegments();
    } finally {
      const panel = document.querySelector(SEGMENT_SELECTOR)?.closest('ytd-engagement-panel-section-list-renderer');
      panel?.querySelector('#visibility-button button, button[aria-label="Close transcript"]')?.click();
      if (expanded) document.querySelector('ytd-watch-metadata #description #collapse, ytd-text-inline-expander #collapse')?.click();
      setTimeout(() => root.removeAttribute('data-ocyt-panel-read'), 300);
    }
  }

  async function getTranscript({ lang, kind } = {}) {
    const id = currentVideoId();
    if (!id) return { ok: false, reason: 'none' };
    const key = `${id}|${lang || ''}|${kind || ''}`;
    if (transcriptCache.has(key)) return transcriptCache.get(key);
    const steps = []; // what was tried, shown in the popup if everything fails

    // The tracks and translations, without touching the captions.
    const info = await callPlayerWithin(3000, 'getCaptionInfo', id);
    if (!info) steps.push('player: no caption info');
    else if (!info.tracks.length) return { ok: false, reason: 'none' };
    const defaultTrack = info?.tracks?.[info.track];
    const wantsDefault = !lang || !defaultTrack || (defaultTrack.lang === lang && defaultTrack.kind === (kind || ''));

    const fromPanel = async () => {
      try {
        const lines = await transcriptFromPanel();
        steps.push(lines.length ? `panel: ${lines.length} lines` : 'panel: nothing to read');
        if (!lines.length) return null;
        return {
          ok: true, videoId: id, source: 'panel', lines,
          tracks: info?.tracks?.length ? info.tracks : [{ lang: '', kind: '', name: 'YouTube transcript' }],
          track: info?.tracks?.length ? Math.max(0, info.track) : 0,
          translations: info?.translations || []
        };
      } catch (error) {
        steps.push(`panel: ${error?.message || 'failed'}`);
        return null;
      }
    };
    const fromCaptions = async () => {
      const response = await callPlayerWithin(20000, 'getTranscript', id, lang ? { lang, kind: kind || '' } : null);
      steps.push(`captions: ${response ? (response.ok ? `${response.lines.length} lines` : response.reason) : 'no answer from the page'}`);
      return response;
    };

    // The video's own language: YouTube's transcript panel first (YouTube's own request,
    // which keeps working when caption requests come back empty), captions second.
    // Another language: captions first, then the panel (in the video's language) rather than nothing.
    let result = wantsDefault ? await fromPanel() : null;
    let captions = null;
    if (!result) {
      captions = await fromCaptions();
      if (captions?.ok) result = captions;
    }
    if (!result && !wantsDefault) result = await fromPanel();
    if (!result) result = { ...(captions?.reason ? captions : { ok: false, reason: 'error' }), detail: steps.join(' · ') };

    if (result.ok) {
      const track = result.tracks[result.track] || {};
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
    if (settings.noteFrames) {
      const frame = noteFrame();
      if (frame) await saveNoteFrame(id, item.id, frame.src);
    }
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
    if (!video) {
      return {
        ok: true, hasVideo: false, hiddenHere: hiddenOnPage(), markedHere: markedOnPage(), peek: document.documentElement.hasAttribute('data-ocyt-peek'),
        hasPlaylist: location.pathname === '/playlist' && new URLSearchParams(location.search).has('list')
      };
    }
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
      reel: reel.index >= 0 ? { index: reel.index, total: reel.clips.length } : null,
      repeat: video.loop,
      silenceFast,
      silenceBlocked: settings.silenceSkip && silenceBlocked,
      segmentStatus,
      segments: segments.map(({ start, end, category }) => ({ start, end, category })),
      filters: { ...filters },
      hiddenHere: hiddenOnPage(),
      commentsHidden: hiddenComments(),
      markedHere: markedOnPage(),
      peek: document.documentElement.hasAttribute('data-ocyt-peek'),
      focusActive: globalThis.OneClickSchedule?.isActive(settings.focusSchedule) ?? true,
      watchedToday: Math.round(watchTime.today + watchTime.pending),
      hasPlaylist: new URLSearchParams(location.search).has('list'),
      channel: { ...watchChannel(), name: watchChannel().name || player.author || '' }
    };
  }

  // ---- Settings ------------------------------------------------------------------
  chrome.storage.sync.get(settings, (stored) => {
    Object.assign(settings, stored);
    buildMatchers();
    scheduleScan();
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
    if (changes.focusSchedule) applyFocus();
    if (changes.blockRules || changes.blockOn || changes.blockComments || changes.blockMinLength || changes.blockMaxAge || changes.hideWatched) {
      buildMatchers();
      scanCards();
    }
    if (changes.blockButton && !settings.blockButton) hideQuickHide();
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
    ping: () => ({ ok: true, version: chrome.runtime.getManifest().version }),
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
    noteFrame: () => ({ ok: true, frame: noteFrame() }),
    setFilters: (request) => setFilters(request),
    getChapters,
    getTranscript: ({ lang, kind }) => getTranscript({ lang, kind }),
    getSecondTrack: async ({ lang, kind, translateFrom }) => {
      const id = currentVideoId();
      if (!id) return { ok: false, reason: 'none' };
      const key = `second|${id}|${lang}|${kind || ''}|${translateFrom ? `${translateFrom.lang}.${translateFrom.kind}` : ''}`;
      if (transcriptCache.has(key)) return transcriptCache.get(key);
      const result = (await callPlayerWithin(20000, 'getSecondTrack', id, { lang, kind, translateFrom })) || { ok: false, reason: 'error' };
      if (result.ok) transcriptCache.set(key, result);
      return result;
    },
    command: ({ name }) => runCommand(name),
    setPeek: ({ value }) => setPeek(value),
    playClips: (request) => playClips(request),
    shadowLine: (request) => shadowLine(request),
    stopShadow: () => {
      stopShadow();
      return { ok: true };
    },
    getPlaylist,
    openPlaylistItem: ({ index }) => openPlaylistItem(Number(index)),
    flushWatchTime: async () => {
      await flushWatchTime();
      return { ok: true };
    },
    stopClips: () => {
      stopReel();
      return { ok: true };
    },
    addBlockRules: async ({ rules }) => ({ ok: true, added: await addRules(rules || []) }),
    flushFilterStats: async () => {
      await flushFilterStats();
      return { ok: true };
    },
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

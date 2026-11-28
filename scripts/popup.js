// OneClickYT popup controller.
// Polls the active YouTube tab once a second, renders only what changed, and
// animates playback progress locally between polls so it moves smoothly.
// User changes are applied optimistically, then sent to the content script.

const QUALITY_LABELS = {
  tiny: '144p', small: '240p', medium: '360p', large: '480p',
  hd720: '720p HD', hd1080: '1080p HD', hd1440: '1440p QHD', hd2160: '4K UHD', highres: '8K'
};
const SPEED = { min: 0.25, max: 3, step: 0.05, presets: [0.5, 0.75, 1, 1.25, 1.5, 2, 3], snap: 0.04 };
const VOLUME = { min: 0, max: 200, step: 5 };
const THEMES = ['system', 'light', 'dark'];
const THEME_ICONS = { system: '#i-auto', light: '#i-sun', dark: '#i-moon' };
const POLL_MS = 1000;
const LOCAL_HOLD_MS = 1500; // ignore polled values this long after a local change

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const el = {
  app: $('.app'),
  statusText: $('#status .status-text'),
  themeBtn: $('#theme-btn'),
  empty: $('#empty'),
  emptyText: $('#empty-text'),
  openYouTube: $('#open-youtube'),
  now: $('.now'),
  playBtn: $('#play-btn'),
  title: $('#now-title'),
  author: $('#now-author'),
  time: $('#now-time'),
  seek: $('#seek'),
  seekFill: $('#progress-fill'),
  seekTip: $('#seek-tip'),
  rungs: $$('.rung'),
  qualityReadout: $('#quality-readout'),
  speedSlider: $('#speed-slider'),
  speedReadout: $('#speed-readout'),
  speedSteps: $$('[data-speed-step]'),
  chips: $$('.chip'),
  volumeSlider: $('#volume-slider'),
  volumeReadout: $('#volume-readout'),
  boostLabel: $('#boost-label'),
  pipBtn: $('#pip-btn'),
  theaterBtn: $('#theater-btn'),
  skipAdsBtn: $('#skip-ads-btn'),
  adsCount: $('#ads-count'),
  autoHDBtn: $('#auto-hd-btn'),
  sourceLink: $('#source-link'),
  toast: $('#toast'),
  // tabs
  tabs: $$('.tab'),
  views: { controls: $('#view-controls'), tools: $('#view-tools'), notes: $('#view-notes') },
  tabNotesCount: $('#tab-notes-count'),
  // tools
  seekLoop: $('#seek-loop'),
  loopModes: $$('[data-loop-mode]'),
  loopA: $('#loop-a'),
  loopB: $('#loop-b'),
  loopAText: $('#loop-a-text'),
  loopBText: $('#loop-b-text'),
  loopClear: $('#loop-clear'),
  keysSheet: $('#keys-sheet'),
  versionText: $('#version-text'),
  frameCopy: $('#frame-copy'),
  frameSave: $('#frame-save'),
  linkCopy: $('#link-copy'),
  linkTime: $('#link-time'),
  resumeSwitch: $('#resume-switch'),
  channelSpeedSwitch: $('#channel-speed-switch'),
  focusChips: $$('[data-focus]'),
  // notes
  noteStamp: $('#note-stamp'),
  noteInput: $('#note-input'),
  noteAutoPause: $('#note-autopause'),
  noteList: $('#note-list'),
  noteEmpty: $('#note-empty'),
  notesCount: $('#notes-count'),
  notesCopy: $('#notes-copy'),
  notesDownload: $('#notes-download')
};

const heldUntil = {}; // control -> timestamp
const hold = (key) => { heldUntil[key] = Date.now() + LOCAL_HOLD_MS; };
const isHeld = (key) => (heldUntil[key] || 0) > Date.now();

// Playback clock used to interpolate progress between polls.
const clock = { time: 0, duration: 0, rate: 1, paused: true, at: 0 };
const nowTime = () =>
  Math.min(clock.duration || Infinity, clock.time + (clock.paused ? 0 : ((performance.now() - clock.at) / 1000) * clock.rate));

// Latest video identity and loop state from the tab.
const video = { id: '', title: '', author: '' };
const loop = { a: null, b: null, enabled: false, repeat: false };
let lastVolumeBeforeMute = 100;

// ---------------------------------------------------------------------------
// Tab API. Outside the extension (opening popup.html directly) a mock is used
// so the UI can be previewed and styled in a normal browser tab.
// ---------------------------------------------------------------------------
const api = globalThis.chrome?.tabs ? createExtensionApi() : createPreviewApi();

function createExtensionApi() {
  let tab = null;

  const send = (action, data = {}) =>
    new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tab.id, { action, ...data }, { frameId: 0 }, (response) => {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve(response);
      });
    });

  return {
    async connect() {
      [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.url || !/^https?:\/\/([^/]+\.)?youtube\.com\//.test(tab.url)) return 'not-youtube';
      try {
        await send('ping');
      } catch {
        // Tab was open before the extension loaded: inject the scripts now.
        try {
          await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['scripts/page-bridge.js'], world: 'MAIN' });
          await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['scripts/content.js'] });
          await send('ping');
        } catch {
          return 'unreachable';
        }
      }
      return 'ok';
    },
    send,
    async togglePip() {
      // executeScript from a popup click carries the user gesture PiP requires.
      const [result] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: async () => {
          const shorts = location.pathname.startsWith('/shorts/');
          const player = document.getElementById(shorts ? 'shorts-player' : 'movie_player');
          const video = player?.querySelector('video') || document.querySelector('video');
          if (!video) return null;
          if (document.pictureInPictureElement) await document.exitPictureInPicture();
          else await video.requestPictureInPicture();
          return document.pictureInPictureElement === video;
        }
      });
      return result?.result ?? null;
    },
    getSettings: (defaults) => chrome.storage.sync.get(defaults),
    setSetting: (key, value) => chrome.storage.sync.set({ [key]: value }),
    getLocal: (key) => chrome.storage.local.get(key).then((result) => result[key]),
    setLocal: (key, value) =>
      (value === undefined ? chrome.storage.local.remove(key) : chrome.storage.local.set({ [key]: value })),
    openYouTube: () => {
      chrome.tabs.create({ url: 'https://www.youtube.com/' });
      window.close();
    },
    version: chrome.runtime.getManifest().version
  };
}

function createPreviewApi() {
  const mode = new URLSearchParams(location.search).get('state');
  const store = { theme: 'system', skipAds: true, autoHD: true };
  const local = {
    'notes:prev1ew': {
      title: 'Designing calm interfaces', author: 'Studio Notes',
      items: [
        { id: 'n1', t: 74, text: 'Rhythm: use a 4px baseline and stick to it' },
        { id: 'n2', t: 251, text: 'Motion should explain state changes, never decorate' },
        { id: 'n3', t: 298, text: 'Restraint checklist:\n1. one accent colour\n2. one display size' }
      ]
    }
  };
  const state = {
    ok: true, hasVideo: mode !== 'nohome',
    title: 'Designing calm interfaces — a deep dive into motion, rhythm and restraint',
    author: 'Studio Notes', quality: 'hd1080',
    qualities: ['hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'],
    speed: 1, volume: 100, currentTime: 312, duration: 1645, paused: false,
    theater: false, isWatch: true, pip: false, isAd: false, adsSkipped: 3,
    videoId: 'prev1ew', loop: { a: 240, b: 330, enabled: true }, repeat: false
  };
  let last = Date.now();
  const tick = () => {
    const now = Date.now();
    if (!state.paused) state.currentTime = Math.min(state.duration, state.currentTime + ((now - last) / 1000) * state.speed);
    last = now;
  };
  const seekTo = (t) => { tick(); state.currentTime = Math.max(0, Math.min(state.duration, t)); return { ok: true, currentTime: state.currentTime }; };
  const actions = {
    ping: () => ({ ok: true }),
    getState: () => { tick(); return { ...state }; },
    setQuality: ({ quality }) => { state.quality = quality; return { ok: true }; },
    setSpeed: ({ speed }) => { tick(); state.speed = Number(speed); return { ok: true }; },
    setVolume: ({ volume }) => { state.volume = Number(volume); return { ok: true }; },
    setTheater: ({ value }) => { state.theater = value; return { ok: true }; },
    seek: ({ time }) => seekTo(Number(time)),
    seekBy: ({ delta }) => { tick(); return seekTo(state.currentTime + Number(delta)); },
    togglePlay: () => { tick(); state.paused = !state.paused; return { ok: true, paused: state.paused }; },
    setPaused: ({ value }) => { tick(); state.paused = !!value; return { ok: true, paused: state.paused }; },
    setRepeat: ({ value }) => { state.repeat = !!value; return { ok: true, repeat: state.repeat }; },
    setLoop: ({ a, b, enabled, clear }) => {
      const l = state.loop;
      if (clear) Object.assign(l, { a: null, b: null, enabled: false });
      if (a !== undefined) l.a = a;
      if (b !== undefined) l.b = b;
      if (l.a !== null && l.b !== null && l.b < l.a) [l.a, l.b] = [l.b, l.a];
      if (enabled !== undefined) l.enabled = !!enabled;
      if (b != null && l.a !== null && enabled === undefined) l.enabled = true;
      if (l.a === null || l.b === null) l.enabled = false;
      return { ok: true, loop: { ...l } };
    },
    captureFrame: ({ mode }) => {
      if (mode === 'save') return { ok: true };
      const canvas = document.createElement('canvas');
      canvas.width = 320; canvas.height = 180;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#e3262c'; ctx.fillRect(0, 0, 320, 180);
      return { ok: true, dataUrl: canvas.toDataURL('image/png') };
    }
  };
  return {
    connect: async () => (mode === 'idle' ? 'not-youtube' : 'ok'),
    send: async (action, data = {}) => actions[action](data),
    togglePip: async () => (state.pip = !state.pip),
    getSettings: async (defaults) => ({ ...defaults, ...store }),
    setSetting: async (key, value) => { store[key] = value; },
    getLocal: async (key) => local[key],
    setLocal: async (key, value) => { local[key] = value; },
    openYouTube: () => window.open('https://www.youtube.com/', '_blank'),
    version: '1.3.0'
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Write to the DOM only when the value actually changed.
function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}
function setAttr(node, name, value) {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}
function setPressed(button, on) {
  setAttr(button, 'aria-pressed', String(!!on));
}

let toastTimer;
function toast(message, { error = false } = {}) {
  el.toast.textContent = message;
  el.toast.classList.toggle('error', error);
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), error ? 2600 : 1600);
}

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

function setFill(slider) {
  const { min, max, value } = slider;
  slider.style.setProperty('--fill', `${((value - min) / (max - min)) * 100}%`);
}

function throttle(fn, wait) {
  let last = 0;
  let timer;
  return (...args) => {
    clearTimeout(timer);
    const remaining = wait - (Date.now() - last);
    if (remaining <= 0) {
      last = Date.now();
      fn(...args);
    } else {
      timer = setTimeout(() => { last = Date.now(); fn(...args); }, remaining);
    }
  };
}

async function command(action, data, failMessage) {
  try {
    const response = await api.send(action, data);
    if (response?.ok === false) throw new Error('rejected');
    return response;
  } catch {
    toast(failMessage || 'Couldn’t reach the video — try reloading the tab', { error: true });
    return null;
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function setAppState(state, label) {
  if (el.app.dataset.state !== state) el.app.dataset.state = state;
  setText(el.statusText, label);
}

function showIdle(message, { offerYouTube = true } = {}) {
  setAppState('idle', 'No video');
  setText(el.emptyText, message);
  el.openYouTube.hidden = !offerYouTube;
  el.empty.hidden = false;
}

function renderQuality(current, available = []) {
  const index = el.rungs.findIndex((rung) => rung.dataset.quality === current);
  el.rungs.forEach((rung, i) => {
    const code = rung.dataset.quality;
    const disabled = available.length > 0 && !available.includes(code);
    if (rung.disabled !== disabled) rung.disabled = disabled;
    setPressed(rung, code === current);
    rung.classList.toggle('lit', index >= 0 && i < index);
    rung.title = disabled ? `${QUALITY_LABELS[code]} isn’t available for this video` : QUALITY_LABELS[code];
  });
  setText(el.qualityReadout, QUALITY_LABELS[current] || 'Auto');
}

function renderSpeed(speed) {
  const value = Number(speed) || 1;
  el.speedSlider.value = value;
  setFill(el.speedSlider);
  setText(el.speedReadout, `${value.toFixed(2)}×`);
  setAttr(el.speedReadout, 'aria-label', `Speed ${value}×, reset to 1×`);
  el.chips.forEach((chip) => setPressed(chip, Math.abs(Number(chip.dataset.speed) - value) < 0.001));
}

function renderVolume(volume) {
  const value = Math.round(Number(volume) || 0);
  el.volumeSlider.value = value;
  setFill(el.volumeSlider);
  setText(el.volumeReadout, value === 0 ? 'Muted' : `${value}%`);
  setAttr(el.volumeReadout, 'aria-label', `Volume ${value}%, reset to 100%`);
  const boosted = value > 100;
  el.volumeReadout.classList.toggle('boosted', boosted);
  el.boostLabel.classList.toggle('on', boosted);
}

function renderProgress() {
  const { duration } = clock;
  const elapsed = clock.paused ? 0 : ((performance.now() - clock.at) / 1000) * clock.rate;
  const time = duration ? Math.min(duration, clock.time + elapsed) : 0;
  if (!el.seek.classList.contains('dragging')) {
    el.seekFill.style.transform = `scaleX(${duration ? time / duration : 0})`;
  }
  setText(el.time, duration ? `${formatTime(time)} / ${formatTime(duration)}` : '');
  setAttr(el.seek, 'aria-valuenow', String(Math.floor(time)));
  setAttr(el.seek, 'aria-valuetext', formatTime(time));
  setText(el.linkTime, formatTime(time));
  if (notes.draftTime === null) setText(el.noteStamp, formatTime(time));
  if (loop.a !== null && loop.b === null) renderLoopRegion();
}

function animateProgress() {
  renderProgress();
  requestAnimationFrame(animateProgress);
}

function syncClock(state) {
  Object.assign(clock, {
    time: state.currentTime || 0,
    duration: state.duration || 0,
    rate: state.isAd ? 1 : state.speed || 1,
    paused: !!state.paused,
    at: performance.now()
  });
  setAttr(el.seek, 'aria-valuemax', String(Math.floor(clock.duration)));
}

function render(state) {
  if (!state?.hasVideo) {
    showIdle('Pick a video on this page and your controls appear here.', { offerYouTube: false });
    return;
  }
  el.empty.hidden = true;
  if (state.isAd) setAppState('ad', state.adsSkipped && el.skipAdsBtn.getAttribute('aria-pressed') === 'true' ? 'Skipping ad' : 'Ad playing');
  else setAppState('live', state.paused ? 'Paused' : 'Live');

  video.title = state.title || '';
  video.author = state.author || '';
  if (state.videoId && state.videoId !== video.id) {
    video.id = state.videoId;
    loadNotes(video.id);
  }
  if (!isHeld('loop') && state.loop) applyLoop({ ...state.loop, repeat: !!state.repeat });

  setText(el.title, state.title || 'Untitled video');
  el.title.title = state.title || '';
  setText(el.author, state.author || 'YouTube');
  el.now.classList.toggle('playing', !state.paused);
  if (!isHeld('seek')) syncClock(state);

  if (!isHeld('quality')) renderQuality(state.quality, state.qualities);
  if (!isHeld('speed')) renderSpeed(state.speed);
  if (!isHeld('volume')) renderVolume(state.volume);
  if (!isHeld('theater')) setPressed(el.theaterBtn, state.theater);
  if (!isHeld('pip')) setPressed(el.pipBtn, state.pip);

  // Theater mode only exists on the regular watch page.
  const theaterAvailable = state.isWatch !== false;
  if (el.theaterBtn.disabled === theaterAvailable) {
    el.theaterBtn.disabled = !theaterAvailable;
    el.theaterBtn.title = theaterAvailable ? 'Theater mode (T)' : 'Theater mode is only on the watch page';
  }

  const skipped = state.adsSkipped || 0;
  el.adsCount.hidden = skipped === 0;
  setText(el.adsCount, String(skipped));
  el.adsCount.title = `${skipped} ad${skipped === 1 ? '' : 's'} skipped in this tab`;
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------
function showView(name) {
  if (!el.views[name]) name = 'controls';
  el.tabs.forEach((tab) => {
    const selected = tab.dataset.view === name;
    setAttr(tab, 'aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  Object.entries(el.views).forEach(([key, view]) => { view.hidden = key !== name; });
  try { localStorage.setItem('oneclickyt-tab', name); } catch { /* storage blocked */ }
}

function bindTabs() {
  el.tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => showView(tab.dataset.view));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      event.stopPropagation();
      const next = el.tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + el.tabs.length) % el.tabs.length];
      showView(next.dataset.view);
      next.focus();
    });
  });
  let saved = 'controls';
  try { saved = localStorage.getItem('oneclickyt-tab') || 'controls'; } catch { /* storage blocked */ }
  showView(saved);
}

// ---------------------------------------------------------------------------
// A–B loop
// ---------------------------------------------------------------------------
function renderLoopRegion() {
  const { duration } = clock;
  if (loop.a === null || !duration) {
    el.seekLoop.hidden = true;
    return;
  }
  const end = loop.b ?? Math.max(loop.a, nowTime());
  el.seekLoop.hidden = false;
  el.seekLoop.style.left = `${(loop.a / duration) * 100}%`;
  el.seekLoop.style.width = `max(2px, ${((end - loop.a) / duration) * 100}%)`;
  el.seekLoop.classList.toggle('on', loop.enabled);
}

function applyLoop(next) {
  Object.assign(loop, {
    a: next.a ?? null,
    b: next.b ?? null,
    enabled: !!next.enabled,
    repeat: next.repeat ?? loop.repeat
  });
  const { a, b } = loop;
  setText(el.loopAText, a === null ? 'Set start' : formatTime(a));
  setText(el.loopBText, b === null ? 'Set end' : formatTime(b));
  el.loopA.classList.toggle('set', a !== null);
  el.loopB.classList.toggle('set', b !== null);
  const mode = loop.repeat ? 'all' : loop.enabled ? 'ab' : 'off';
  el.loopModes.forEach((btn) => setPressed(btn, btn.dataset.loopMode === mode));
  renderLoopRegion();
}

async function setLoopMode(mode) {
  if (mode === 'ab' && (loop.a === null || loop.b === null)) {
    toast('Set A and B first', { error: true });
    return;
  }
  hold('loop');
  const [loopResponse, repeatResponse] = await Promise.all([
    command('setLoop', { enabled: mode === 'ab' }),
    command('setRepeat', { value: mode === 'all' })
  ]);
  if (!loopResponse?.loop || !repeatResponse) return;
  applyLoop({ ...loopResponse.loop, repeat: repeatResponse.repeat });
  toast({ off: 'Loop off', ab: `Looping ${formatTime(loop.a)} → ${formatTime(loop.b)}`, all: 'Repeating the whole video' }[mode]);
}

async function updateLoop(change, message) {
  hold('loop');
  const response = await command('setLoop', change);
  if (!response?.loop) return;
  if (response.loop.enabled && loop.repeat) await command('setRepeat', { value: false });
  applyLoop({ ...response.loop, repeat: response.loop.enabled ? false : loop.repeat });
  if (message) toast(message(response.loop));
}

function setLoopPoint(point) {
  const time = Math.round(nowTime() * 10) / 10;
  updateLoop({ [point]: time }, (l) =>
    l.enabled ? `Looping ${formatTime(l.a)} → ${formatTime(l.b)}` : `${point.toUpperCase()} set at ${formatTime(time)}`);
}

// ---------------------------------------------------------------------------
// Capture & share
// ---------------------------------------------------------------------------
async function copyFrame() {
  const response = await command('captureFrame', { mode: 'copy' }, 'Couldn’t capture this frame');
  if (!response?.dataUrl) return;
  try {
    const blob = await (await fetch(response.dataUrl)).blob();
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
    toast(`Frame at ${formatTime(nowTime())} copied`);
  } catch {
    toast('Clipboard blocked — try Save PNG', { error: true });
  }
}

async function saveFrame() {
  if (await command('captureFrame', { mode: 'save' }, 'Couldn’t capture this frame')) toast('Frame saved to Downloads');
}

const momentLink = (seconds) => `https://youtu.be/${video.id}?t=${Math.floor(seconds)}`;

async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    toast(message);
  } catch {
    toast('Clipboard blocked', { error: true });
  }
}

// ---------------------------------------------------------------------------
// Timestamped notes (stored per video in chrome.storage.local)
// ---------------------------------------------------------------------------
const notes = { key: null, items: [], draftTime: null, resumeAfter: false };

async function loadNotes(id) {
  notes.key = id ? `notes:${id}` : null;
  const data = notes.key ? await api.getLocal(notes.key) : null;
  notes.items = data?.items || [];
  renderNotes();
}

function saveNotes() {
  if (!notes.key) return;
  api.setLocal(notes.key, notes.items.length
    ? { title: video.title, author: video.author, updatedAt: Date.now(), items: notes.items }
    : undefined);
}

function renderNotes() {
  const items = [...notes.items].sort((x, y) => x.t - y.t);
  const fragment = document.createDocumentFragment();
  for (const note of items) {
    const li = document.createElement('li');
    li.className = 'note';
    const time = document.createElement('button');
    time.type = 'button';
    time.className = 'note-time';
    time.textContent = formatTime(note.t);
    time.title = 'Jump to this moment';
    time.addEventListener('click', () => seekTo(note.t));
    const text = document.createElement('p');
    text.className = 'note-text';
    text.textContent = note.text;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'note-del';
    del.setAttribute('aria-label', `Delete note at ${formatTime(note.t)}`);
    del.innerHTML = '<svg><use href="#i-x"/></svg>';
    del.addEventListener('click', () => {
      notes.items = notes.items.filter((n) => n.id !== note.id);
      saveNotes();
      renderNotes();
      toast('Note deleted');
    });
    li.append(time, text, del);
    fragment.append(li);
  }
  el.noteList.replaceChildren(fragment);
  const count = items.length;
  el.noteEmpty.hidden = count > 0;
  setText(el.notesCount, String(count));
  setText(el.tabNotesCount, String(count));
  el.tabNotesCount.hidden = count === 0;
  el.notesCopy.disabled = count === 0;
  el.notesDownload.disabled = count === 0;
}

async function setPaused(value) {
  const response = await command('setPaused', { value });
  if (!response) return;
  clock.time = nowTime();
  clock.at = performance.now();
  clock.paused = !!value;
  el.now.classList.toggle('playing', !value);
}

function startDraft() {
  if (notes.draftTime !== null) return;
  notes.draftTime = Math.floor(nowTime());
  setText(el.noteStamp, formatTime(notes.draftTime));
  if (el.noteAutoPause.checked && !clock.paused) {
    notes.resumeAfter = true;
    setPaused(true);
  }
}

function endDraft() {
  notes.draftTime = null;
  if (notes.resumeAfter) setPaused(false);
  notes.resumeAfter = false;
}

function commitNote() {
  const text = el.noteInput.value.trim();
  if (!text || !video.id) return;
  notes.items.push({ id: crypto.randomUUID(), t: notes.draftTime ?? Math.floor(nowTime()), text });
  saveNotes();
  renderNotes();
  el.noteInput.value = '';
  toast(`Note pinned at ${formatTime(notes.draftTime ?? nowTime())}`);
  endDraft();
}

function notesMarkdown() {
  const items = [...notes.items].sort((x, y) => x.t - y.t);
  return [
    `# ${video.title || 'YouTube video'}`,
    '',
    `${video.author ? `${video.author} · ` : ''}https://youtu.be/${video.id}`,
    '',
    ...items.map((n) => `- [${formatTime(n.t)}](${momentLink(n.t)}) ${n.text.replace(/\n/g, '\n  ')}`),
    ''
  ].join('\n');
}

function downloadNotes() {
  const name = (video.title || 'notes').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80);
  const url = URL.createObjectURL(new Blob([notesMarkdown()], { type: 'text/markdown' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name} — notes.md`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast('Notes downloaded');
}

function bindNotes() {
  try { el.noteAutoPause.checked = localStorage.getItem('oneclickyt-note-autopause') !== 'false'; } catch { /* storage blocked */ }
  el.noteAutoPause.addEventListener('change', () => {
    try { localStorage.setItem('oneclickyt-note-autopause', String(el.noteAutoPause.checked)); } catch { /* storage blocked */ }
  });

  el.noteInput.addEventListener('input', () => {
    if (el.noteInput.value.trim()) startDraft();
  });
  el.noteInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      commitNote();
    } else if (event.key === 'Escape' && el.noteInput.value) {
      event.preventDefault();
      el.noteInput.value = '';
      endDraft();
    }
  });
  el.noteInput.addEventListener('blur', () => {
    if (!el.noteInput.value.trim() && notes.draftTime !== null) endDraft();
  });
  // Re-pin the draft to the current moment.
  el.noteStamp.addEventListener('click', () => {
    if (notes.draftTime === null) return;
    notes.draftTime = Math.floor(nowTime());
    setText(el.noteStamp, formatTime(notes.draftTime));
    el.noteInput.focus();
  });

  el.notesCopy.addEventListener('click', () => copyText(notesMarkdown(), 'Notes copied as Markdown'));
  el.notesDownload.addEventListener('click', downloadNotes);
}

// ---------------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------------
function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  const label = `Theme: ${theme}`;
  el.themeBtn.title = label;
  el.themeBtn.setAttribute('aria-label', label);
  el.themeBtn.querySelector('use').setAttribute('href', THEME_ICONS[theme]);
  try { localStorage.setItem('oneclickyt-theme', theme); } catch { /* storage blocked */ }
}

// Apply the cached theme synchronously to avoid a flash on open.
try { applyTheme(localStorage.getItem('oneclickyt-theme') || 'system'); } catch { applyTheme('system'); }

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------
const sendSpeed = throttle((speed) => command('setSpeed', { speed }), 80);
const sendVolume = throttle(async (volume) => {
  const response = await command('setVolume', { volume });
  if (response?.blocked) toast('Click the YouTube video once, then try the boost again', { error: true });
}, 80);

function setSpeed(value, { snap = false } = {}) {
  let next = Math.round(value / SPEED.step) * SPEED.step;
  if (snap) {
    const preset = SPEED.presets.find((p) => Math.abs(p - next) <= SPEED.snap);
    if (preset) next = preset;
  }
  next = Number(clamp(next, SPEED.min, SPEED.max).toFixed(2));
  hold('speed');
  renderSpeed(next);
  clock.time += clock.paused ? 0 : ((performance.now() - clock.at) / 1000) * clock.rate;
  clock.at = performance.now();
  clock.rate = next;
  sendSpeed(next);
}

function setVolume(value) {
  const next = clamp(Math.round(value / VOLUME.step) * VOLUME.step, VOLUME.min, VOLUME.max);
  if (next > 0) lastVolumeBeforeMute = next;
  hold('volume');
  renderVolume(next);
  sendVolume(next);
}

function toggleMute() {
  const current = Number(el.volumeSlider.value);
  setVolume(current > 0 ? 0 : lastVolumeBeforeMute || 100);
  if (current > 0) lastVolumeBeforeMute = current;
}

function togglePlay() {
  el.now.classList.toggle('playing');
  command('togglePlay').then((response) => {
    if (!response) return;
    el.now.classList.toggle('playing', !response.paused);
    clock.time += clock.paused ? 0 : ((performance.now() - clock.at) / 1000) * clock.rate;
    clock.at = performance.now();
    clock.paused = response.paused;
  });
}

async function seekTo(time) {
  hold('seek');
  clock.time = clamp(time, 0, clock.duration);
  clock.at = performance.now();
  const response = await command('seek', { time: clock.time });
  if (response?.currentTime !== undefined) clock.time = response.currentTime;
}

function seekBy(delta) {
  if (!clock.duration) return;
  const now = clock.time + (clock.paused ? 0 : ((performance.now() - clock.at) / 1000) * clock.rate);
  seekTo(now + delta);
  toast(`${delta > 0 ? 'Forward' : 'Back'} ${Math.abs(delta)}s`);
}

function toggleTheater() {
  if (el.theaterBtn.disabled) return;
  const next = el.theaterBtn.getAttribute('aria-pressed') !== 'true';
  hold('theater');
  setPressed(el.theaterBtn, next);
  command('setTheater', { value: next }, 'Theater mode works on the watch page only');
}

async function togglePip() {
  hold('pip');
  try {
    const on = await api.togglePip();
    if (on === null) throw new Error('no video');
    setPressed(el.pipBtn, on);
  } catch {
    toast('Mini player isn’t available here', { error: true });
  }
}

function bindSeek() {
  const ratioAt = (event) => {
    const rect = el.seek.getBoundingClientRect();
    return clamp((event.clientX - rect.left) / rect.width, 0, 1);
  };
  const preview = (ratio) => {
    el.seekTip.style.left = `${clamp(ratio * 100, 6, 94)}%`;
    setText(el.seekTip, formatTime(ratio * clock.duration));
  };

  el.seek.addEventListener('pointermove', (event) => {
    if (!clock.duration) return;
    const ratio = ratioAt(event);
    preview(ratio);
    if (el.seek.classList.contains('dragging')) el.seekFill.style.transform = `scaleX(${ratio})`;
  });
  el.seek.addEventListener('pointerdown', (event) => {
    if (!clock.duration) return;
    el.seek.setPointerCapture(event.pointerId);
    el.seek.classList.add('dragging');
    const ratio = ratioAt(event);
    preview(ratio);
    el.seekFill.style.transform = `scaleX(${ratio})`;
  });
  const finish = (event) => {
    if (!el.seek.classList.contains('dragging')) return;
    el.seek.classList.remove('dragging');
    seekTo(ratioAt(event) * clock.duration);
  };
  el.seek.addEventListener('pointerup', finish);
  el.seek.addEventListener('pointercancel', () => el.seek.classList.remove('dragging'));
  el.seek.addEventListener('keydown', (event) => {
    const steps = { ArrowLeft: -5, ArrowRight: 5, PageDown: -30, PageUp: 30 };
    if (event.key in steps) {
      event.preventDefault();
      event.stopPropagation();
      seekBy(steps[event.key]);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      seekTo(event.key === 'Home' ? 0 : clock.duration - 1);
    }
  });
}

function bindControls(settings) {
  el.themeBtn.addEventListener('click', () => {
    settings.theme = THEMES[(THEMES.indexOf(settings.theme) + 1) % THEMES.length];
    applyTheme(settings.theme);
    api.setSetting('theme', settings.theme);
  });

  el.openYouTube.addEventListener('click', () => api.openYouTube());
  el.playBtn.addEventListener('click', togglePlay);
  bindSeek();

  el.rungs.forEach((rung) => rung.addEventListener('click', async () => {
    const code = rung.dataset.quality;
    hold('quality');
    renderQuality(code, el.rungs.filter((r) => !r.disabled).map((r) => r.dataset.quality));
    if (await command('setQuality', { quality: code })) toast(`Quality → ${QUALITY_LABELS[code]}`);
  }));

  // Speed: drag (snaps to presets), wheel, ± steps, presets, click readout to reset.
  el.speedSlider.addEventListener('input', () => setSpeed(Number(el.speedSlider.value), { snap: true }));
  el.speedSlider.addEventListener('wheel', (event) => {
    event.preventDefault();
    setSpeed(Number(el.speedSlider.value) + (event.deltaY < 0 ? 0.05 : -0.05));
  }, { passive: false });
  el.speedSteps.forEach((btn) => btn.addEventListener('click', () =>
    setSpeed(Number(el.speedSlider.value) + Number(btn.dataset.speedStep))));
  el.chips.forEach((chip) => chip.addEventListener('click', () => setSpeed(Number(chip.dataset.speed))));
  el.speedReadout.addEventListener('click', () => setSpeed(1));

  // Volume: drag, wheel, click readout to reset to 100%.
  el.volumeSlider.addEventListener('input', () => setVolume(Number(el.volumeSlider.value)));
  el.volumeSlider.addEventListener('wheel', (event) => {
    event.preventDefault();
    setVolume(Number(el.volumeSlider.value) + (event.deltaY < 0 ? VOLUME.step : -VOLUME.step));
  }, { passive: false });
  el.volumeReadout.addEventListener('click', () => setVolume(100));

  el.pipBtn.addEventListener('click', togglePip);
  el.theaterBtn.addEventListener('click', toggleTheater);

  [[el.skipAdsBtn, 'skipAds', 'Skip ads'], [el.autoHDBtn, 'autoHD', 'Auto HD']].forEach(([btn, key, label]) => {
    setPressed(btn, settings[key]);
    btn.addEventListener('click', () => {
      settings[key] = !settings[key];
      setPressed(btn, settings[key]);
      api.setSetting(key, settings[key]);
      toast(`${label} ${settings[key] ? 'on' : 'off'}`);
    });
  });

  // Tools
  el.loopA.addEventListener('click', () => setLoopPoint('a'));
  el.loopB.addEventListener('click', () => setLoopPoint('b'));
  el.loopModes.forEach((btn) => btn.addEventListener('click', () => setLoopMode(btn.dataset.loopMode)));
  el.loopClear.addEventListener('click', () => updateLoop({ clear: true }, () => 'Loop points cleared'));
  el.frameCopy.addEventListener('click', copyFrame);
  el.frameSave.addEventListener('click', saveFrame);
  el.linkCopy.addEventListener('click', () => {
    const t = nowTime();
    copyText(momentLink(t), `Link copied · starts at ${formatTime(t)}`);
  });

  [[el.resumeSwitch, 'resume', 'Resume'], [el.channelSpeedSwitch, 'channelSpeed', 'Speed per channel']].forEach(([sw, key, label]) => {
    setAttr(sw, 'aria-checked', String(!!settings[key]));
    sw.addEventListener('click', () => {
      settings[key] = !settings[key];
      setAttr(sw, 'aria-checked', String(settings[key]));
      api.setSetting(key, settings[key]);
      toast(`${label} ${settings[key] ? 'on' : 'off'}`);
    });
  });

  el.focusChips.forEach((chip) => {
    const key = chip.dataset.focus;
    setPressed(chip, settings.focus?.[key]);
    chip.addEventListener('click', () => {
      settings.focus = { ...settings.focus, [key]: !settings.focus?.[key] };
      setPressed(chip, settings.focus[key]);
      api.setSetting('focus', settings.focus);
      toast(`${chip.textContent} ${settings.focus[key] ? 'hidden' : 'shown'}`);
    });
  });

  bindNotes();

  // Keyboard shortcuts, mirroring YouTube's own where they exist.
  const shortcuts = {
    '?': () => el.keysSheet.togglePopover(),
    a: () => setLoopPoint('a'),
    b: () => setLoopPoint('b'),
    s: copyFrame,
    n: () => {
      showView('notes');
      el.noteInput.focus();
    },
    k: togglePlay,
    ' ': togglePlay,
    j: () => seekBy(-10),
    l: () => seekBy(10),
    m: toggleMute,
    t: toggleTheater,
    i: togglePip,
    '[': () => setSpeed(Number(el.speedSlider.value) - 0.25),
    ']': () => setSpeed(Number(el.speedSlider.value) + 0.25),
    '<': () => setSpeed(Number(el.speedSlider.value) - 0.25),
    '>': () => setSpeed(Number(el.speedSlider.value) + 0.25)
  };
  document.addEventListener('keydown', (event) => {
    if (el.app.dataset.state === 'idle' || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.matches('input, textarea')) return;
    // Let Space activate a focused button instead of toggling playback.
    if (event.key === ' ' && target?.matches('button, [role="slider"]')) return;
    const action = shortcuts[event.key.toLowerCase()];
    if (!action) return;
    event.preventDefault();
    action();
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function poll() {
  try {
    render(await api.send('getState'));
  } catch {
    setAppState('live', 'Reconnecting');
  }
}

(async function init() {
  el.sourceLink.title = `OneClickYT v${api.version}`;
  el.versionText.textContent = `OneClickYT v${api.version}`;
  // Settings and the tab connection don't depend on each other: load both at once.
  const [settings, connection] = await Promise.all([
    api.getSettings({
      theme: 'system', skipAds: false, autoHD: false, resume: true, channelSpeed: false,
      focus: { recs: false, comments: false, shorts: false, endcards: false }
    }),
    api.connect()
  ]);
  applyTheme(settings.theme);
  bindTabs();
  bindControls(settings);

  if (connection === 'not-youtube') {
    showIdle('Open any YouTube video and your controls appear here.');
    return;
  }
  if (connection === 'unreachable') {
    showIdle('Couldn’t connect to this tab. Reload the YouTube page and try again.', { offerYouTube: false });
    return;
  }

  await poll();
  requestAnimationFrame(animateProgress);
  setInterval(poll, POLL_MS);
})();

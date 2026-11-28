// OneClickYT popup controller.
// Reads live state from the active YouTube tab once a second and renders it;
// user changes are applied optimistically and sent to the content script.

const QUALITY_LABELS = {
  tiny: '144p', small: '240p', medium: '360p', large: '480p',
  hd720: '720p HD', hd1080: '1080p HD', hd1440: '1440p QHD', hd2160: '4K UHD', highres: '8K'
};
const SPEED = { min: 0.25, max: 3, step: 0.05 };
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
  progress: $('#progress-fill'),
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
  autoHDBtn: $('#auto-hd-btn'),
  version: $('#version'),
  toast: $('#toast')
};

const heldUntil = {}; // control -> timestamp
const hold = (key) => { heldUntil[key] = Date.now() + LOCAL_HOLD_MS; };
const isHeld = (key) => (heldUntil[key] || 0) > Date.now();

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
          const video = document.querySelector('#movie_player video') || document.querySelector('video');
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
    openYouTube: () => {
      chrome.tabs.create({ url: 'https://www.youtube.com/' });
      window.close();
    },
    version: chrome.runtime.getManifest().version
  };
}

function createPreviewApi() {
  const mode = new URLSearchParams(location.search).get('state');
  const store = { theme: 'system', skipAds: false, autoHD: true };
  const state = {
    ok: true, hasVideo: true,
    title: 'Designing calm interfaces — a deep dive into motion, rhythm and restraint',
    author: 'Studio Notes', quality: 'hd1080',
    qualities: ['hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'],
    speed: 1, volume: 100, currentTime: 312, duration: 1645, paused: false,
    theater: false, pip: false, isAd: false
  };
  setInterval(() => { if (!state.paused) state.currentTime = Math.min(state.duration, state.currentTime + state.speed); }, 1000);
  const actions = {
    ping: () => ({ ok: true }),
    getState: () => ({ ...state }),
    setQuality: ({ quality }) => { state.quality = quality; return { ok: true }; },
    setSpeed: ({ speed }) => { state.speed = Number(speed); return { ok: true }; },
    setVolume: ({ volume }) => { state.volume = Number(volume); return { ok: true }; },
    setTheater: ({ value }) => { state.theater = value; return { ok: true }; },
    togglePlay: () => { state.paused = !state.paused; return { ok: true, paused: state.paused }; }
  };
  return {
    connect: async () => (mode === 'idle' ? 'not-youtube' : 'ok'),
    send: async (action, data = {}) => actions[action](data),
    togglePip: async () => (state.pip = !state.pip),
    getSettings: async (defaults) => ({ ...defaults, ...store }),
    setSetting: async (key, value) => { store[key] = value; },
    openYouTube: () => window.open('https://www.youtube.com/', '_blank'),
    version: '1.1.0'
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
let toastTimer;
function toast(message, { error = false } = {}) {
  el.toast.textContent = message;
  el.toast.classList.toggle('error', error);
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1800);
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
  el.app.dataset.state = state;
  el.statusText.textContent = label;
}

function showIdle(message) {
  setAppState('idle', 'No video');
  el.emptyText.textContent = message;
  el.empty.hidden = false;
}

function renderQuality(current, available = []) {
  const index = el.rungs.findIndex((rung) => rung.dataset.quality === current);
  el.rungs.forEach((rung, i) => {
    const code = rung.dataset.quality;
    rung.disabled = available.length > 0 && !available.includes(code);
    rung.setAttribute('aria-pressed', String(code === current));
    rung.classList.toggle('lit', index >= 0 && i < index);
    rung.title = rung.disabled ? `${QUALITY_LABELS[code]} not available for this video` : QUALITY_LABELS[code];
  });
  el.qualityReadout.textContent = QUALITY_LABELS[current] || 'Auto';
}

function renderSpeed(speed) {
  const value = Number(speed) || 1;
  el.speedSlider.value = value;
  setFill(el.speedSlider);
  el.speedReadout.textContent = `${value.toFixed(2)}×`;
  el.chips.forEach((chip) => chip.setAttribute('aria-pressed', String(Math.abs(Number(chip.dataset.speed) - value) < 0.001)));
}

function renderVolume(volume) {
  const value = Math.round(Number(volume) || 0);
  el.volumeSlider.value = value;
  setFill(el.volumeSlider);
  el.volumeReadout.textContent = `${value}%`;
  const boosted = value > 100;
  el.volumeReadout.classList.toggle('boosted', boosted);
  el.boostLabel.classList.toggle('on', boosted);
}

function setPressed(button, on) {
  button.setAttribute('aria-pressed', String(!!on));
}

function render(state) {
  if (!state?.hasVideo) {
    showIdle('This page has no video yet. Pick one and your controls appear here.');
    return;
  }
  el.empty.hidden = true;
  if (state.isAd) setAppState('ad', 'Ad playing');
  else setAppState('live', state.paused ? 'Paused' : 'Live');

  el.title.textContent = state.title || 'Untitled video';
  el.title.title = state.title || '';
  el.author.textContent = state.author || 'YouTube';
  el.time.textContent = state.duration ? `${formatTime(state.currentTime)} / ${formatTime(state.duration)}` : '';
  el.progress.style.width = state.duration ? `${(state.currentTime / state.duration) * 100}%` : '0';
  el.now.classList.toggle('playing', !state.paused);

  if (!isHeld('quality')) renderQuality(state.quality, state.qualities);
  if (!isHeld('speed')) renderSpeed(state.speed);
  if (!isHeld('volume')) renderVolume(state.volume);
  if (!isHeld('theater')) setPressed(el.theaterBtn, state.theater);
  if (!isHeld('pip')) setPressed(el.pipBtn, state.pip);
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
function setSpeed(value) {
  const clamped = Math.min(SPEED.max, Math.max(SPEED.min, Math.round(value / SPEED.step) * SPEED.step));
  hold('speed');
  renderSpeed(clamped);
  sendSpeed(clamped);
}
const sendSpeed = throttle((speed) => command('setSpeed', { speed }), 80);
const sendVolume = throttle((volume) => command('setVolume', { volume }), 80);

function togglePlay() {
  el.now.classList.toggle('playing');
  command('togglePlay').then((response) => {
    if (response) el.now.classList.toggle('playing', !response.paused);
  });
}

function toggleTheater() {
  const next = el.theaterBtn.getAttribute('aria-pressed') !== 'true';
  hold('theater');
  setPressed(el.theaterBtn, next);
  command('setTheater', { value: next }, 'Theater mode works on the watch page only');
}

function bindControls(settings) {
  el.themeBtn.addEventListener('click', () => {
    settings.theme = THEMES[(THEMES.indexOf(settings.theme) + 1) % THEMES.length];
    applyTheme(settings.theme);
    api.setSetting('theme', settings.theme);
  });

  el.openYouTube.addEventListener('click', () => api.openYouTube());
  el.playBtn.addEventListener('click', togglePlay);

  el.rungs.forEach((rung) => rung.addEventListener('click', async () => {
    const code = rung.dataset.quality;
    hold('quality');
    renderQuality(code, el.rungs.filter((r) => !r.disabled).map((r) => r.dataset.quality));
    if (await command('setQuality', { quality: code })) toast(`Quality → ${QUALITY_LABELS[code]}`);
  }));

  el.speedSlider.addEventListener('input', () => setSpeed(Number(el.speedSlider.value)));
  el.speedSteps.forEach((btn) => btn.addEventListener('click', () =>
    setSpeed(Number(el.speedSlider.value) + Number(btn.dataset.speedStep))));
  el.chips.forEach((chip) => chip.addEventListener('click', () => setSpeed(Number(chip.dataset.speed))));

  el.volumeSlider.addEventListener('input', () => {
    hold('volume');
    renderVolume(el.volumeSlider.value);
    sendVolume(Number(el.volumeSlider.value));
  });

  el.pipBtn.addEventListener('click', async () => {
    hold('pip');
    try {
      const on = await api.togglePip();
      if (on === null) throw new Error('no video');
      setPressed(el.pipBtn, on);
    } catch {
      toast('Mini player isn’t available here', { error: true });
    }
  });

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

  // Keyboard shortcuts, mirroring YouTube's own where they exist.
  document.addEventListener('keydown', (event) => {
    if (el.app.dataset.state === 'idle' || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target.matches('input')) return;
    const key = event.key.toLowerCase();
    if (key === 'k') togglePlay();
    else if (key === 't') toggleTheater();
    else if (key === '[' || key === '<') setSpeed(Number(el.speedSlider.value) - 0.25);
    else if (key === ']' || key === '>') setSpeed(Number(el.speedSlider.value) + 0.25);
    else return;
    event.preventDefault();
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
  el.version.textContent = `v${api.version}`;
  const settings = await api.getSettings({ theme: 'system', skipAds: false, autoHD: false });
  applyTheme(settings.theme);
  bindControls(settings);

  const connection = await api.connect();
  if (connection === 'not-youtube') {
    showIdle('Open any YouTube video and your controls appear here.');
    return;
  }
  if (connection === 'unreachable') {
    showIdle('Couldn’t connect to this tab. Reload the YouTube page and try again.');
    return;
  }

  await poll();
  setInterval(poll, POLL_MS);
})();

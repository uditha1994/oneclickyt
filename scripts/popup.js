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
  emptyTitle: $('#empty-title'),
  openYouTube: $('#open-youtube'),
  reloadTab: $('#reload-tab'),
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
  chips: $$('.chip[data-speed]'), // speed presets only — focus and segment chips have their own handlers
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
  views: {
    controls: $('#view-controls'), tools: $('#view-tools'), chapters: $('#view-chapters'),
    notes: $('#view-notes'), smart: $('#view-smart')
  },
  // chapters
  seekMarks: $('#seek-marks'),
  chapterList: $('#chapter-list'),
  chaptersEmpty: $('#chapters-empty'),
  chaptersCount: $('#chapters-count'),
  chapterPrev: $('#chapter-prev'),
  chapterNext: $('#chapter-next'),
  chapterStepper: $('#chapter-stepper'),
  contentsModes: $$('[data-contents]'),
  paneChapters: $('#pane-chapters'),
  paneTranscript: $('#pane-transcript'),
  contentsNew: $('#contents-new'),
  // transcript
  transcriptLang: $('#transcript-lang'),
  transcriptSearch: $('#transcript-search'),
  transcriptHits: $('#transcript-hits'),
  hitPrev: $('#hit-prev'),
  hitNext: $('#hit-next'),
  transcriptList: $('#transcript-list'),
  transcriptState: $('#transcript-state'),
  transcriptSkeleton: $('#transcript-skeleton'),
  transcriptStateText: $('#transcript-state-text'),
  transcriptRetry: $('#transcript-retry'),
  transcriptDetail: $('#transcript-detail'),
  transcriptNow: $('#transcript-now'),
  transcriptStamps: $('#transcript-stamps'),
  transcriptCopy: $('#transcript-copy'),
  transcriptDownload: $('#transcript-download'),
  globalKeys: $('#global-keys'),
  globalKeysHint: $('#global-keys-hint'),
  shortcutsEdit: $('#shortcuts-edit'),
  openLibrary: $('#open-library'),
  clipSave: $('#clip-save'),
  clipsPlay: $('#clips-play'),
  clipsPlayText: $('#clips-play-text'),
  panelBtn: $('#panel-btn'),
  // content filter
  blockSheet: $('#block-sheet'),
  blockCount: $('#block-count'),
  blockSwitch: $('#block-switch'),
  blockStats: $('#block-stats'),
  blockChannel: $('#block-channel'),
  blockChannelText: $('#block-channel-text'),
  blockForm: $('#block-form'),
  blockInput: $('#block-input'),
  blockTypes: $$('[data-block-type]'),
  blockAdd: $('#block-add'),
  blockGroups: $('#block-groups'),
  blockEmpty: $('#block-empty'),
  blockButton: $('#block-button'),
  blockPeek: $('#block-peek'),
  blockLength: $('#block-length'),
  blockAge: $('#block-age'),
  blockComments: $('#block-comments'),
  blockWatched: $('#block-watched'),
  panePlaylist: $('#pane-playlist'),
  playlistMode: $('[data-contents="playlist"]'),
  plannerTemplate: $('#planner-template'),
  emptyPlanner: $('#empty-planner'),
  goalBtn: $('#goal-btn'),
  goalBtnText: $('#goal-btn-text'),
  goalMini: $('#goal-mini'),
  goalSheet: $('#goal-sheet'),
  goalRing: $('#goal-ring-fill'),
  goalToday: $('#goal-today'),
  goalOf: $('#goal-of'),
  goalWeek: $('#goal-week'),
  goalBars: $('#goal-bars'),
  goalSelect: $('#goal-select'),
  goalActions: $$('[data-goal-action]'),
  reportTrend: $('#report-trend'),
  readToggle: $('#read-toggle'),
  kpToggle: $('#kp-toggle'),
  kpCard: $('#kp-card'),
  kpSub: $('#kp-sub'),
  kpClose: $('#kp-close'),
  kpBody: $('#kp-body'),
  kpFoot: $('#kp-foot'),
  kpSave: $('#kp-save'),
  kpCopy: $('#kp-copy'),
  kpRedo: $('#kp-redo'),
  kpTabPoints: $('#kp-tab-points'),
  kpTabQuiz: $('#kp-tab-quiz'),
  kpPoints: $('#kp-points'),
  kpQuiz: $('#kp-quiz'),
  quizBody: $('#quiz-body'),
  transcriptDual: $('#transcript-dual'),
  autoChapters: $('#auto-chapters'),
  autoChaptersNote: $('#auto-chapters-note'),
  autoChaptersFoot: $('#auto-chapters-foot'),
  autoChaptersClear: $('#auto-chapters-clear'),
  readHint: $('#read-hint'),
  transcriptRead: $('#transcript-read'),
  readSave: $('#read-save'),
  floatQuote: $('#float-quote'),
  floatWord: $('#float-word'),
  floatWordText: $('#float-word-text'),
  floatMeaning: $('#float-meaning'),
  exportPack: $('#export-pack'),
  exportAnki: $('#export-anki'),
  shadowCard: $('#shadow-card'),
  shadowPhase: $('#shadow-phase'),
  shadowDots: $('#shadow-dots'),
  shadowCheck: $('#shadow-check'),
  shadowStop: $('#shadow-stop'),
  shadowLine: $('#shadow-line'),
  shadowMeter: $('#shadow-meter'),
  shadowResult: $('#shadow-result'),
  shadowScore: $('#shadow-score'),
  shadowVerdict: $('#shadow-verdict-text'),
  shadowPace: $('#shadow-pace'),
  shadowPlay: $('#shadow-play'),
  shadowNote: $('#shadow-note'),
  shadowBest: $('#shadow-best'),
  shadowSave: $('#shadow-save'),
  transcriptWrap: $('.transcript-wrap'),
  searchBox: $('.transcript-tools .search-box'),
  palette: $('#palette'),
  paletteInput: $('#palette-input'),
  paletteList: $('#palette-list'),
  reviewCount: $('#review-count'),
  reportChannels: $('#report-channels'),
  reportTopics: $('#report-topics'),
  exportSheet: $('#export-sheet'),
  exportFormats: $$('[data-export-format]'),
  exportParts: $$('[data-export-part]'),
  exportNotesCount: $('#export-notes-count'),
  exportClipsCount: $('#export-clips-count'),
  exportChaptersCount: $('#export-chapters-count'),
  exportPreview: $('#export-preview'),
  exportCopy: $('#export-copy'),
  exportDownload: $('#export-download'),
  focusChipsGroup: $('#focus-chips'),
  scheduleOpen: $('#schedule-open'),
  scheduleSheet: $('#schedule-sheet'),
  scheduleSwitch: $('#schedule-switch'),
  scheduleStatus: $('#schedule-status'),
  schedulePresets: $$('[data-preset]'),
  scheduleDays: $$('[data-day]'),
  scheduleFrom: $('#schedule-from'),
  scheduleTo: $('#schedule-to'),
  noteCompose: $('.note-compose'),
  selBar: $('#transcript-selbar'),
  selInfo: $('#sel-info'),
  selNote: $('#sel-note'),
  selCopy: $('#sel-copy'),
  selClear: $('#sel-clear'),
  transcriptFoot: $('.transcript-foot'),
  memorySwitch: $('#memory-switch'),
  // picture
  filterSliders: $$('[data-filter]'),
  mirrorBtn: $('#mirror-btn'),
  filtersReset: $('#filters-reset'),
  // smart
  savedTotal: $('#saved-total'),
  savedToday: $('#saved-today'),
  savedParts: $$('[data-saved]'),
  sbSwitch: $('#sb-switch'),
  sbCats: $('#sb-cats'),
  sbChips: $$('[data-sb]'),
  silenceSwitch: $('#silence-switch'),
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
  noteFrames: $('#note-frames'),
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
// Opened as Chrome's side panel (popup.html?panel): stays open and follows the active tab.
const isPanel = new URLSearchParams(location.search).has('panel');
if (isPanel) document.documentElement.dataset.panel = '';
const closePopup = () => { if (!isPanel) window.close(); };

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
      tab = null;
      const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!active?.id) return 'not-youtube';
      // The side panel can't read tab URLs (that would need the "tabs" permission),
      // so there OneClickYT asks the tab directly: only YouTube tabs answer.
      if (!active.url) {
        tab = active;
        try {
          await send('ping');
          return 'ok';
        } catch {
          tab = null;
          return 'not-youtube';
        }
      }
      if (!/^https?:\/\/([^/]+\.)?youtube\.com\//.test(active.url)) return 'not-youtube';
      tab = active;
      try {
        await send('ping');
      } catch {
        // No answer. If OneClickYT's page script is already there, this tab still runs the
        // version from before an update: it needs a reload (the old scripts can't be replaced).
        try {
          const [probe] = await chrome.scripting.executeScript({
            target: { tabId: tab.id }, world: 'MAIN',
            func: () => !!(window.__oneClickYTBridge || window.__oneClickYTBridge2)
          });
          if (probe?.result) return 'stale';
        } catch { /* fall through to injecting */ }
        // Tab was open before the extension was installed: inject the scripts now.
        try {
          await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['scripts/page-bridge.js'], world: 'MAIN' });
          await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['scripts/schedule.js', 'scripts/content.js'] });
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
    hasSponsorPermission: () => chrome.permissions.contains({ origins: ['https://sponsor.ajay.app/*'] }),
    requestSponsorPermission: () => chrome.permissions.request({ origins: ['https://sponsor.ajay.app/*'] }),
    setLocal: (key, value) =>
      (value === undefined ? chrome.storage.local.remove(key) : chrome.storage.local.set({ [key]: value })),
    openYouTube: () => {
      chrome.tabs.create({ url: 'https://www.youtube.com/' });
      closePopup();
    },
    openLibrary: (hash = '') => {
      chrome.tabs.create({ url: chrome.runtime.getURL(`library.html${hash}`) });
      closePopup();
    },
    getReviewData: () => globalThis.OneClickReview.load(),
    openShortcuts: () => {
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
      closePopup();
    },
    async openSidePanel() {
      // Must run inside the click (a user gesture).
      const win = await chrome.windows.getCurrent();
      await chrome.sidePanel.open({ windowId: win.id });
      window.close();
    },
    isConnected: () => !!tab,
    reloadTab: () => chrome.tabs.reload(tab.id),
    // Shadowing phases from the YouTube tab (content.js → shadow:phase).
    onShadowPhase: (listener) => chrome.runtime.onMessage.addListener((message, sender) => {
      if (message?.type === 'shadow:phase' && sender.tab?.id === tab?.id) listener(message);
      return false;
    }),
    // The popup can't show Chrome's microphone prompt, so a tab asks once for the extension.
    openMicSetup: () => {
      chrome.tabs.create({ url: chrome.runtime.getURL('mic.html') });
      closePopup();
    },
    fakeSpeech: false,
    summarizer: () => globalThis.Summarizer,
    languageModel: () => globalThis.LanguageModel,
    // Side panel: follow tab switches and navigations in this window.
    onTabChange(listener) {
      chrome.tabs.onActivated.addListener(listener);
      chrome.tabs.onUpdated.addListener((_id, info, changed) => {
        if (changed.active && (info.url || info.status === 'complete')) listener();
      });
    },
    getCommands: () => chrome.commands.getAll(),
    onLocalChange: (listener) => chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') listener(changes);
    }),
    version: chrome.runtime.getManifest().version
  };
}

let previewReloaded = false;
const previewShadow = { timer: null, listeners: [], emit: (message) => previewShadow.listeners.forEach((fn) => fn(message)) };
function createPreviewApi() {
  const mode = new URLSearchParams(location.search).get('state');
  const store = {
    theme: 'system', skipAds: true, autoHD: true,
    blockRules: [
      { id: 'r1', type: 'channel', value: '@clickbaitdaily', name: 'Clickbait Daily' },
      { id: 'r2', type: 'keyword', value: 'reaction' },
      { id: 'r3', type: 'keyword', value: 'prank' },
      { id: 'r4', type: 'video', value: 'dQw4w9WgXcQ', name: 'Never Gonna Give You Up' },
      { id: 'r5', type: 'highlight', value: 'design systems', name: 'design systems' },
      { id: 'r6', type: 'highlight', value: '@3blue1brown', name: '3Blue1Brown' }
    ]
  };
  const dayKey = (offset) => { const d = new Date(); d.setDate(d.getDate() - offset); return d.toLocaleDateString('en-CA'); };
  const local = {
    watchLog: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [dayKey(d), { videos: {
      [`a${d}`]: { s: 1500 + d * 120, t: 'Designing calm interfaces — motion and rhythm', c: 'Studio Notes' },
      [`b${d}`]: { s: 900 + (d % 3) * 400, t: 'But what is a neural network? Deep learning', c: '3Blue1Brown' },
      [`c${d}`]: { s: d % 2 ? 1200 : 300, t: 'Design systems in practice: tokens and components', c: 'Figma' },
      [`d${d}`]: { s: 420, t: 'Lo-fi beats to study to', c: 'Lofi Girl' }
    } }])),
    watchTime: { days: { [dayKey(6)]: 2900, [dayKey(5)]: 5400, [dayKey(4)]: 1800, [dayKey(3)]: 4300, [dayKey(2)]: 3700, [dayKey(1)]: 6100, [dayKey(0)]: 2520 } },
    blockStats: { day: new Date().toLocaleDateString('en-CA'), today: 37, total: 412, byRule: { r1: 140, r2: 251, r3: 21 } },
    timeSaved: {
      total: { speed: 5420, silence: 1310, sponsor: 905, ads: 290 },
      day: new Date().toLocaleDateString('en-CA'),
      today: { speed: 610, silence: 185, sponsor: 64, ads: 30 }
    },
    'notes:prev1ew': {
      title: 'Designing calm interfaces', author: 'Studio Notes', updatedAt: Date.now() - 3 * 86400000,
      items: [
        { id: 'n1', t: 74, text: 'Rhythm: use a 4px baseline and stick to it' },
        { id: 'n2', t: 251, text: 'Motion should explain state changes, never decorate' },
        { id: 'n3', t: 298, text: 'Restraint checklist:\n1. one accent colour\n2. one display size' },
        { id: 'n4', t: 330, end: 420, text: 'Motion demo — the panel slide' }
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
    videoId: 'prev1ew', loop: { a: 240, b: 330, enabled: true }, repeat: false,
    silenceFast: false, silenceBlocked: false, segmentStatus: 'ok',
    segments: [{ start: 600, end: 655, category: 'sponsor' }, { start: 1590, end: 1645, category: 'outro' }],
    filters: { brightness: 1, contrast: 1, saturate: 1, mirror: false },
    hiddenHere: 6, peek: false, channel: { handle: '@studionotes', name: 'Studio Notes' },
    watchedToday: 2520, hasPlaylist: mode !== 'noplaylist', markedHere: 3
  };
  const previewPlaylist = {
    id: 'PLpreview', title: 'Design systems, start to finish', total: 14, position: 4,
    items: [
      ['Why design systems fail', 742, 100], ['Tokens before components', 1288, 100], ['Naming that scales', 905, 60],
      ['Designing calm interfaces', 1645, 19], ['Motion with purpose', 1130, 0], ['Accessible colour', 1420, 0],
      ['Type scales in practice', 980, 0], ['Documentation people read', 1515, 0], ['Versioning without pain', 870, 0],
      ['Case study: a settings page', 2210, 0]
    ].map(([title, duration, watched], i) => ({ id: `v${i}`, title, duration, watched, current: i === 3 }))
  };
  const previewChapters = [
    { start: 0, title: 'Intro' }, { start: 95, title: 'Why calm interfaces matter' },
    { start: 240, title: 'Rhythm & spacing' }, { start: 330, title: 'Motion with purpose' },
    { start: 720, title: 'Restraint in practice' }, { start: 1080, title: 'Case study: a settings page' },
    { start: 1290, title: 'Q&A' }
  ];
  const previewSentences = [
    'Welcome back — today we look at what makes an interface feel calm.',
    'Calm doesn’t mean empty; it means every element has a reason to be there.',
    'Start with rhythm: a 4px baseline grid keeps spacing predictable.',
    'When spacing is predictable, people stop noticing it, and that is the goal.',
    'Next, motion. Motion should explain a change of state, never decorate it.',
    'A panel that slides in tells you where it came from and where it will go.',
    'Keep durations short: most transitions feel right between 150 and 250 milliseconds.',
    'Easing matters more than duration. Ease out when things arrive.',
    'Restraint is the hardest part. Pick one accent colour and defend it.',
    'Use one display size for headings; let weight do the rest of the work.',
    'Here is a settings page before the redesign. Notice how everything shouts.',
    'After: the same controls, grouped by task, with quieter labels.',
    'We removed two thirds of the borders and nothing got harder to find.',
    'A good test: squint at the screen. What still stands out should matter most.',
    'Let’s take a few questions from the chat.'
  ];
  const previewLines = Array.from({ length: 90 }, (_, i) => ({
    start: Math.round(i * 18.2 * 10) / 10,
    text: previewSentences[i % previewSentences.length]
  }));
  const previewTracks = [
    { lang: 'en', kind: '', name: 'English' },
    { lang: 'en', kind: 'asr', name: 'English (auto-generated)' },
    { lang: 'si', kind: '', name: 'Sinhala' }
  ];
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
    getChapters: () => ({ ok: true, videoId: state.videoId, chapters: ['nochapters', 'autochapters'].includes(mode) ? [] : previewChapters }),
    getTranscript: async ({ lang, kind }) => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      if (mode === 'notranscript') return { ok: false, reason: 'none' };
      const i = Math.max(0, previewTracks.findIndex((t) => t.lang === lang && t.kind === (kind || '')));
      return {
        ok: true, videoId: state.videoId, tracks: previewTracks, track: i, lines: previewLines,
        translations: [{ lang: 'si', name: 'Sinhala' }, { lang: 'ta', name: 'Tamil' }, { lang: 'fr', name: 'French' }]
      };
    },
    getSecondTrack: async ({ lang }) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return { ok: true, lines: previewLines.map((line) => ({ start: line.start + 0.3, text: `[${lang}] ${line.text}` })) };
    },
    setFilters: (change) => {
      const f = state.filters;
      for (const key of ['brightness', 'contrast', 'saturate']) if (change[key] !== undefined) f[key] = Number(change[key]);
      if (change.mirror !== undefined) f.mirror = !!change.mirror;
      if (change.reset) Object.assign(f, { brightness: 1, contrast: 1, saturate: 1, mirror: false });
      return { ok: true, filters: { ...f } };
    },
    flushStats: () => ({ ok: true }),
    flushFilterStats: () => ({ ok: true }),
    flushWatchTime: () => ({ ok: true }),
    getPlaylist: () => ({ ok: true, playlist: state.hasPlaylist ? previewPlaylist : null }),
    openPlaylistItem: ({ index }) => { previewPlaylist.items.forEach((item, i) => { item.current = i === index; }); previewPlaylist.position = index + 1; return { ok: true }; },
    setPeek: ({ value }) => { state.peek = !!value; return { ok: true, peek: state.peek }; },
    shadowLine: ({ start, end, times, rate, speakMs }) => {
      // Play the phases the content script would send, on timers.
      clearTimeout(previewShadow.timer);
      const listenMs = ((end - start) / rate) * 1000;
      const turn = speakMs || (end - start) * 1000 + 900;
      const step = (round) => {
        previewShadow.emit({ type: 'shadow:phase', phase: 'listen', round, times, ms: listenMs });
        previewShadow.timer = setTimeout(() => {
          previewShadow.emit({ type: 'shadow:phase', phase: 'speak', round, times, ms: turn });
          previewShadow.timer = setTimeout(() => {
            if (round < times) step(round + 1);
            else previewShadow.emit({ type: 'shadow:phase', phase: 'done', round, times });
          }, turn);
        }, listenMs);
      };
      setTimeout(() => step(1), 0);
      return { ok: true };
    },
    stopShadow: () => {
      clearTimeout(previewShadow.timer);
      previewShadow.emit({ type: 'shadow:phase', phase: 'stopped' });
      return { ok: true };
    },
    playClips: ({ clips }) => { state.reel = { index: 0, total: clips.length }; return { ok: true, reel: state.reel }; },
    stopClips: () => { state.reel = null; return { ok: true }; },
    reloadSegments: () => ({ ok: true, status: 'ok' }),
    captureFrame: ({ mode }) => {
      if (mode === 'save') return { ok: true };
      const canvas = document.createElement('canvas');
      canvas.width = 320; canvas.height = 180;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#e3262c'; ctx.fillRect(0, 0, 320, 180);
      return { ok: true, dataUrl: canvas.toDataURL('image/png') };
    },
    noteFrame: () => {
      // A gradient with the time on it, standing in for the video.
      const canvas = document.createElement('canvas');
      canvas.width = 320; canvas.height = 180;
      const ctx = canvas.getContext('2d');
      const gradient = ctx.createLinearGradient(0, 0, 320, 180);
      gradient.addColorStop(0, '#1d2b53'); gradient.addColorStop(1, '#e3262c');
      ctx.fillStyle = gradient; ctx.fillRect(0, 0, 320, 180);
      ctx.fillStyle = '#fff'; ctx.font = '700 28px system-ui'; ctx.fillText(formatTime(state.currentTime), 20, 160);
      return { ok: true, frame: { src: canvas.toDataURL('image/jpeg', 0.72), t: state.currentTime } };
    }
  };
  return {
    connect: async () => (mode === 'idle' ? 'not-youtube' : mode === 'stale' && !previewReloaded ? 'stale' : 'ok'),
    send: async (action, data = {}) => actions[action](data),
    togglePip: async () => (state.pip = !state.pip),
    getSettings: async (defaults) => ({ ...defaults, ...store }),
    setSetting: async (key, value) => { store[key] = value; },
    getLocal: async (key) => local[key],
    hasSponsorPermission: async () => true,
    requestSponsorPermission: async () => true,
    setLocal: async (key, value) => { local[key] = value; },
    openYouTube: () => window.open('https://www.youtube.com/', '_blank'),
    openLibrary: (hash = '') => window.open(`library.html${hash}`, '_blank'),
    getReviewData: async () => ({ ...local }),
    openShortcuts: () => toast('Opens chrome://extensions/shortcuts'),
    openSidePanel: () => window.open('popup.html?panel', '_blank', 'width=380,height=900'),
    isConnected: () => mode !== 'idle',
    reloadTab: async () => { previewReloaded = true; },
    onTabChange: () => {},
    onShadowPhase: (listener) => { previewShadow.listeners.push(listener); },
    openMicSetup: () => window.open('mic.html', '_blank'),
    fakeSpeech: true,
    summarizer: () => previewSummarizer,
    languageModel: () => previewLanguageModel,
    getCommands: async () => [
      { name: '_execute_action', description: '', shortcut: '⌥⇧Y' },
      { name: 'toggle-play', description: 'Play / pause the YouTube video', shortcut: '⌥⇧K' },
      { name: 'seek-back', description: 'Back 10 seconds', shortcut: '⌥⇧J' },
      { name: 'add-bookmark', description: 'Bookmark this moment in your notes', shortcut: '⌥⇧B' },
      { name: 'seek-forward', description: 'Forward 10 seconds', shortcut: '' },
      { name: 'speed-up', description: 'Faster (+0.25×)', shortcut: '' },
      { name: 'speed-down', description: 'Slower (−0.25×)', shortcut: '' },
      { name: 'next-chapter', description: 'Next chapter', shortcut: '' },
      { name: 'prev-chapter', description: 'Previous chapter', shortcut: '' }
    ],
    onLocalChange: () => {},
    version: '1.18.0'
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
  // Re-show as a popover so the toast sits above any open sheet (top layer, newest on top).
  if (el.toast.hidePopover) {
    if (el.toast.matches(':popover-open')) el.toast.hidePopover();
    el.toast.showPopover();
  }
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), error ? 2600 : 1600);
}

const formatRange = (a, b) => `${formatTime(a)}–${formatTime(b)}`;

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

// Scroll cues: each scrolling list says whether there's more above or below, and CSS fades that edge.
function watchScroll(list) {
  const update = () => {
    const more = list.scrollHeight - list.clientHeight > 2;
    const up = more && list.scrollTop > 2;
    const down = more && list.scrollTop + list.clientHeight < list.scrollHeight - 2;
    const value = up && down ? 'both' : up ? 'up' : down ? 'down' : 'none';
    if (list.dataset.scroll !== value) list.dataset.scroll = value;
  };
  list.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(list);
  new MutationObserver(() => requestAnimationFrame(update)).observe(list, { childList: true });
  update();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function setAppState(state, label) {
  if (el.app.dataset.state !== state) el.app.dataset.state = state;
  setText(el.statusText, label);
  el.statusText.title = label;
}

function showIdle(message, { offerYouTube = true, offerReload = false, title = 'No video in this tab' } = {}) {
  setAppState('idle', offerReload ? 'Reload' : 'No video');
  setText(el.emptyTitle, title);
  setText(el.emptyText, message);
  el.openYouTube.hidden = !offerYouTube;
  el.reloadTab.hidden = !offerReload;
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
  renderChapterProgress(time);
  renderTranscriptProgress(time);
}

// Redrawn every frame while playing; while paused only when something moved (a poll, a drag,
// a loop mark), so an open popup on a paused video costs nothing.
let progressDrawn = '';
function animateProgress() {
  const key = clock.paused ? `${clock.at}|${clock.time}|${clock.duration}|${notes.draftTime}|${loop.a}|${loop.b}` : '';
  if (!key || key !== progressDrawn) {
    renderProgress();
    progressDrawn = key;
  }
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
  renderSeekMarks();
}

function render(state) {
  if (state) renderBlockLive(state);
  if (!state?.hasVideo) {
    if (state?.hasPlaylist) {
      showIdle('Here’s how long this playlist takes. Pick a video to get your controls.', { offerYouTube: false });
      showIdlePlanner();
    } else {
      showIdle('Pick a video on this page and your controls appear here.', { offerYouTube: false });
      el.emptyPlanner.hidden = true;
    }
    return;
  }
  el.emptyPlanner.hidden = true;
  renderWatchToday(state.watchedToday);
  if (el.playlistMode.hidden === !!state.hasPlaylist) {
    el.playlistMode.hidden = !state.hasPlaylist;
    if (!state.hasPlaylist && contentsMode === 'playlist') setContentsMode('chapters');
  }
  if (state.speed) planner.liveSpeed = state.speed;
  el.empty.hidden = true;
  if (state.isAd) setAppState('ad', state.adsSkipped && el.skipAdsBtn.getAttribute('aria-pressed') === 'true' ? 'Skipping ad' : 'Ad playing');
  else if (state.silenceFast) setAppState('live', 'Skipping silence');
  else setAppState('live', state.paused ? 'Paused' : 'Live');

  video.title = state.title || '';
  video.author = state.author || '';
  if (state.videoId && state.videoId !== video.id) {
    video.id = state.videoId;
    loadNotes(video.id);
    loadChapters(video.id);
    resetTranscript();
  }
  if (!isHeld('loop') && state.loop) applyLoop({ ...state.loop, repeat: !!state.repeat });
  if (!isHeld('reel')) renderReel(state.reel || null);

  setText(el.title, state.title || 'Untitled video');
  el.title.title = state.title || '';
  if (!chapters.list.length) setText(el.author, state.author || 'YouTube');
  if (JSON.stringify(state.segments || []) !== JSON.stringify(skipSegments)) {
    skipSegments = state.segments || [];
    renderSeekMarks(true);
  }
  if (!isHeld('filters') && state.filters) renderFilters(state.filters);
  if (state.silenceBlocked && !silenceHintShown) {
    silenceHintShown = true;
    toast('Click the YouTube video once to start skipping silences', { error: true });
  }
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
// Chapters + seek-bar marks
// ---------------------------------------------------------------------------
const chapters = { videoId: null, list: [], index: -1, rows: [] };
let skipSegments = [];
let seekMarksKey = '';
let silenceHintShown = false;

const chapterEnd = (i) => chapters.list[i + 1]?.start ?? clock.duration;

function chapterIndexAt(time) {
  let index = -1;
  for (let i = 0; i < chapters.list.length; i += 1) {
    if (chapters.list[i].start <= time + 0.25) index = i;
    else break;
  }
  return index;
}

async function loadChapters(id, attempt = 0) {
  if (attempt === 0) {
    Object.assign(chapters, { videoId: id, list: [], index: -1 });
    renderChapters();
  }
  let response = null;
  try {
    response = await api.send('getChapters');
  } catch { /* tab busy; retry below */ }
  if (chapters.videoId !== id) return;
  if (response?.chapters?.length) {
    chapters.list = response.chapters;
    renderChapters();
    renderSeekMarks(true);
    if (transcript.status === 'ready') renderTranscript();
  } else if (attempt < 3) {
    // Description-based chapters can appear a moment after the page loads.
    setTimeout(() => loadChapters(id, attempt + 1), 2500);
  } else {
    // Still none: use chapters made earlier from this video's transcript, if any.
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(`oneclickyt-autoch-${id}`)); } catch { /* none */ }
    if (saved?.length) useAutoChapters(saved);
  }
}

function renderChapters() {
  const fragment = document.createDocumentFragment();
  chapters.rows = chapters.list.map((chapter, i) => {
    const li = document.createElement('li');
    li.className = 'chapter';
    const time = document.createElement('button');
    time.type = 'button';
    time.className = 'chapter-time';
    time.textContent = formatTime(chapter.start);
    const title = document.createElement('button');
    title.type = 'button';
    title.className = 'chapter-title';
    title.textContent = chapter.title || `Chapter ${i + 1}`;
    title.title = chapter.title;
    const jump = () => seekTo(chapter.start);
    time.addEventListener('click', jump);
    title.addEventListener('click', jump);
    const loopBtn = document.createElement('button');
    loopBtn.type = 'button';
    loopBtn.className = 'chapter-loop';
    loopBtn.setAttribute('aria-label', `Loop chapter ${chapter.title}`);
    loopBtn.title = 'Loop this chapter';
    loopBtn.innerHTML = '<svg><use href="#i-loop"/></svg>';
    loopBtn.addEventListener('click', () => loopChapter(i));
    li.append(time, title, loopBtn);
    fragment.append(li);
    return li;
  });
  el.chapterList.replaceChildren(fragment);
  el.chaptersEmpty.hidden = chapters.list.length > 0;
  el.autoChaptersFoot.hidden = !chapters.list[0]?.auto;
  setText(el.chaptersCount, chapters.list.length ? `–/${chapters.list.length}` : '0');
  el.chapterPrev.disabled = el.chapterNext.disabled = chapters.list.length === 0;
  chapters.index = -1;
  if (!chapters.list.length) {
    el.author.classList.remove('now-chapter');
    setText(el.author, video.author || 'YouTube');
  }
}

function renderChapterProgress(time) {
  if (!chapters.list.length) return;
  const index = chapterIndexAt(time);
  if (index !== chapters.index) {
    chapters.rows[chapters.index]?.classList.remove('current');
    chapters.rows[index]?.classList.add('current');
    chapters.index = index;
    const current = chapters.list[index];
    el.author.classList.toggle('now-chapter', !!current);
    setText(el.author, current ? current.title : video.author || 'YouTube');
    el.author.title = current ? `Chapter ${index + 1} of ${chapters.list.length}` : '';
    setText(el.chaptersCount, `${index + 1}/${chapters.list.length}`);
    if (!el.views.chapters.hidden) scrollCurrentChapter('smooth');
  }
  const row = chapters.rows[index];
  if (row) {
    const start = chapters.list[index].start;
    const span = Math.max(1, chapterEnd(index) - start);
    row.style.setProperty('--p', `${Math.min(100, ((time - start) / span) * 100)}%`);
  }
  chapters.rows.forEach((li, i) => {
    li.classList.toggle('looping', loop.enabled && loop.a === chapters.list[i].start && loop.b === chapterEnd(i));
  });
}

// Keep the current chapter in the middle of the list (only the list scrolls, not the popup).
function scrollCurrentChapter(behavior = 'auto') {
  const row = chapters.rows[chapters.index];
  const list = el.chapterList;
  if (!row || list.clientHeight === 0) return;
  const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
  list.scrollTo({ top: list.scrollTop + offset - (list.clientHeight - row.offsetHeight) / 2, behavior });
}

function jumpChapter(direction) {
  if (!chapters.list.length) {
    toast('This video has no chapters', { error: true });
    return;
  }
  const time = nowTime();
  let index = Math.max(0, chapterIndexAt(time));
  if (direction < 0) {
    if (time - chapters.list[index].start < 3) index = Math.max(0, index - 1);
  } else {
    index = Math.min(chapters.list.length - 1, index + 1);
  }
  seekTo(chapters.list[index].start);
  toast(chapters.list[index].title || `Chapter ${index + 1}`);
}

function loopChapter(i) {
  const chapter = chapters.list[i];
  updateLoop({ a: chapter.start, b: chapterEnd(i) }, () => `Looping “${chapter.title}”`);
}

function renderSeekMarks(force = false) {
  const { duration } = clock;
  const key = `${video.id}|${Math.round(duration)}|${chapters.list.length}|${skipSegments.length}|${transcript.query}|${transcript.hits.length}`;
  if (!force && key === seekMarksKey) return;
  seekMarksKey = key;
  const fragment = document.createDocumentFragment();
  if (duration) {
    for (const chapter of chapters.list.slice(1)) {
      const tick = document.createElement('span');
      tick.className = 'tick';
      tick.style.left = `${(chapter.start / duration) * 100}%`;
      fragment.append(tick);
    }
    for (const segment of skipSegments) {
      const mark = document.createElement('span');
      mark.className = 'seg-mark';
      mark.dataset.cat = segment.category;
      mark.style.left = `${(segment.start / duration) * 100}%`;
      mark.style.width = `${((segment.end - segment.start) / duration) * 100}%`;
      fragment.append(mark);
    }
    // Where the searched word is said, across the whole video.
    for (const i of transcript.hits.slice(0, 300)) {
      const hit = document.createElement('span');
      hit.className = 'hit';
      hit.style.left = `${(transcript.lines[i].start / duration) * 100}%`;
      fragment.append(hit);
    }
  }
  el.seekMarks.replaceChildren(fragment);
}

// ---------------------------------------------------------------------------
// Contents tab: chapters / transcript
// ---------------------------------------------------------------------------
let contentsMode = 'chapters';

function setContentsMode(mode, { focusSearch = false } = {}) {
  contentsMode = ['transcript', 'playlist'].includes(mode) ? mode : 'chapters';
  if (contentsMode === 'playlist' && el.playlistMode.hidden) contentsMode = 'chapters';
  const isTranscript = contentsMode === 'transcript';
  const isPlaylist = contentsMode === 'playlist';
  el.contentsModes.forEach((btn) => setPressed(btn, btn.dataset.contents === contentsMode));
  el.paneChapters.hidden = isTranscript || isPlaylist;
  el.paneTranscript.hidden = !isTranscript;
  el.panePlaylist.hidden = !isPlaylist;
  el.chapterStepper.hidden = isTranscript || isPlaylist;
  if (isPlaylist) {
    mountPlanner(el.panePlaylist);
    loadPlaylist();
  }
  el.transcriptLang.hidden = !isTranscript || transcript.tracks.length < 2;
  try { localStorage.setItem('oneclickyt-contents', contentsMode); } catch { /* storage blocked */ }
  if (isTranscript) {
    if (transcript.status === 'idle' && video.id) loadTranscript();
    transcript.follow = true;
    el.transcriptNow.hidden = true;
    requestAnimationFrame(() => scrollToLine(transcript.index, 'auto'));
    if (focusSearch) el.transcriptSearch.focus();
  } else {
    scrollCurrentChapter();
  }
}

// ---------------------------------------------------------------------------
// Transcript: search, follow along, quote into notes, export
// ---------------------------------------------------------------------------
const transcript = {
  videoId: null, status: 'idle', reason: '', tracks: [], track: -1, lines: [],
  rows: [], index: -1, follow: true, query: '', hits: [], hit: -1, attempts: 0,
  selection: null, anchor: null, alt: null, translations: []
};

const TRANSCRIPT_MESSAGES = {
  none: 'This video has no captions, so there’s no transcript.',
  ad: 'An ad is playing. The transcript loads as soon as it ends…',
  loading: 'The video is still loading. Trying again…',
  blocked: 'YouTube didn’t share the captions this time. Play the video for a few seconds, then try again.',
  empty: 'The captions for this video came back empty. Try again, or pick another language.',
  error: 'Couldn’t reach the video. Reload the YouTube tab, then try again.'
};

function savedTrack() {
  try { return JSON.parse(localStorage.getItem('oneclickyt-transcript-lang')) || {}; } catch { return {}; }
}

function resetTranscript() {
  Object.assign(transcript, {
    videoId: null, status: 'idle', reason: '', tracks: [], track: -1, lines: [],
    rows: [], index: -1, follow: true, query: '', hits: [], hit: -1, attempts: 0,
    selection: null, anchor: null, alt: null, translations: []
  });
  renderSelection();
  el.transcriptSearch.value = '';
  el.transcriptList.replaceChildren();
  renderTranscriptState();
  renderHits();
  if (contentsMode === 'transcript' && !el.views.chapters.hidden) loadTranscript();
}

async function loadTranscript(wanted = savedTrack()) {
  const id = video.id;
  if (!id) return;
  Object.assign(transcript, { videoId: id, status: 'loading' });
  if (!transcript.attempts) transcript.reason = '';
  renderTranscriptState();
  let response = null;
  try {
    response = await api.send('getTranscript', { lang: wanted.lang, kind: wanted.kind });
  } catch { /* tab busy */ }
  if (transcript.videoId !== id) return;
  // The player can be a moment behind a new video, or busy with an ad: try again by itself.
  const retry = { loading: [6, 1500], ad: [60, 3000] }[response?.reason];
  if (retry && transcript.attempts < retry[0]) {
    transcript.attempts += 1;
    transcript.reason = response.reason;
    transcript.status = 'loading';
    renderTranscriptState();
    setTimeout(() => { if (transcript.videoId === id) loadTranscript(wanted); }, retry[1]);
    return;
  }
  transcript.tracks = response?.tracks || [];
  transcript.track = response?.track ?? -1;
  if (response?.ok) {
    transcript.lines = response.lines;
    transcript.translations = response.translations || [];
    transcript.alt = null;
    transcript.status = 'ready';
    renderTranscript();
    renderDualSelect();
    if (savedDual()) loadSecondLanguage(savedDual());
    try {
      if (!localStorage.getItem('oneclickyt-tip-select')) {
        localStorage.setItem('oneclickyt-tip-select', '1');
        setTimeout(() => toast('Tip: Shift+click lines to save a passage'), 700);
      }
    } catch { /* storage blocked */ }
  } else {
    transcript.lines = [];
    transcript.status = 'error';
    transcript.reason = response?.reason || 'error';
    transcript.detail = response?.detail || response?.error || (response ? '' : 'no answer from the tab');
    el.transcriptList.replaceChildren();
  }
  renderLangSelect();
  renderTranscriptState();
}

function renderLangSelect() {
  const { tracks, track } = transcript;
  const options = tracks.map((t, i) => {
    const option = document.createElement('option');
    option.value = String(i);
    option.textContent = t.name;
    option.selected = i === track;
    return option;
  });
  el.transcriptLang.replaceChildren(...options);
  el.transcriptLang.hidden = contentsMode !== 'transcript' || tracks.length < 2;
}

function renderTranscriptState() {
  const { status, reason } = transcript;
  const ready = status === 'ready';
  el.transcriptState.hidden = ready;
  el.transcriptSkeleton.hidden = status !== 'loading' && status !== 'idle';
  const waiting = status === 'loading' && TRANSCRIPT_MESSAGES[reason];
  setText(el.transcriptStateText, status === 'error' ? TRANSCRIPT_MESSAGES[reason] || TRANSCRIPT_MESSAGES.error
    : waiting || 'Loading the transcript…');
  el.transcriptRetry.hidden = !(status === 'error' && reason !== 'none');
  // Show what was tried, so a failure can be reported precisely.
  const detail = status === 'error' && reason !== 'none' ? transcript.detail : '';
  el.transcriptDetail.hidden = !detail;
  if (detail) {
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Copy details';
    copy.addEventListener('click', () => copyText(`OneClickYT v${api.version} · ${video.id} · ${reason} · ${detail}`, 'Details copied'));
    el.transcriptDetail.replaceChildren(`Details: ${detail}`, copy);
  }
  el.transcriptSearch.disabled = !ready;
  el.transcriptCopy.disabled = !ready;
  el.kpToggle.disabled = !ready;
  if (!ready) closeKeypoints();
  el.transcriptDownload.disabled = !ready;
  el.transcriptStamps.disabled = !ready;
  if (!ready) el.transcriptNow.hidden = true;
}

function highlight(node, text, pattern) {
  if (!pattern) {
    node.textContent = text;
    return;
  }
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const mark = document.createElement('mark');
    mark.textContent = match[0];
    parts.push(mark);
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  node.replaceChildren(...parts);
}

const searchPattern = (query) =>
  (query ? new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi') : null);

function renderTranscript() {
  const fragment = document.createDocumentFragment();
  const pattern = searchPattern(transcript.query);
  let c = 0;
  transcript.rows = transcript.lines.map((line, i) => {
    // Chapter headings sit between the lines, like sections in a book.
    while (c < chapters.list.length && chapters.list[c].start <= line.start + 0.25) {
      const heading = document.createElement('li');
      heading.className = 'line-chapter';
      heading.textContent = chapters.list[c].title || `Chapter ${c + 1}`;
      fragment.append(heading);
      c += 1;
    }
    const li = document.createElement('li');
    li.className = 'line';
    li.dataset.i = String(i);
    const time = document.createElement('button');
    time.type = 'button';
    time.className = 'line-time';
    time.textContent = formatTime(line.start);
    time.setAttribute('aria-label', `Play from ${formatTime(line.start)}`);
    const text = document.createElement('span');
    text.className = 'line-text';
    highlight(text, line.text, pattern);
    const note = document.createElement('button');
    note.type = 'button';
    note.className = 'line-note';
    note.title = 'Add this line to your notes (Shift+click lines to select several)';
    note.setAttribute('aria-label', `Add the line at ${formatTime(line.start)} to notes`);
    note.innerHTML = '<svg><use href="#i-quote"/></svg>';
    const shadowBtn = document.createElement('button');
    shadowBtn.type = 'button';
    shadowBtn.className = 'line-note line-shadow';
    shadowBtn.title = `Shadowing: hear this line ${shadowPrefs().times}× at ${shadowPrefs().rate}×, and repeat it out loud after each${shadowPrefs().check ? ' (speaking check on)' : ''}`;
    shadowBtn.setAttribute('aria-label', `Practise saying the line at ${formatTime(line.start)}`);
    shadowBtn.innerHTML = '<svg><use href="#i-mic"/></svg>';
    const actions = document.createElement('span');
    actions.className = 'line-actions';
    actions.append(note, shadowBtn);
    li.append(time, text, actions);
    if (transcript.alt?.[i]) {
      const alt = document.createElement('span');
      alt.className = 'line-alt';
      alt.textContent = transcript.alt[i];
      li.append(alt);
    }
    fragment.append(li);
    return li;
  });
  el.transcriptList.replaceChildren(fragment);
  transcript.index = -1;
  transcript.selection = null;
  renderSelection();
  if (reading.on) renderReading();
  renderTranscriptProgress(nowTime());
  requestAnimationFrame(() => scrollToLine(transcript.index, 'auto'));
}

function lineIndexAt(time) {
  const { lines } = transcript;
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].start <= time + 0.2) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

function scrollToLine(index, behavior = 'smooth') {
  if (reading.on) {
    scrollReadingTo(index, behavior);
    return;
  }
  const row = transcript.rows[index];
  if (!row || el.paneTranscript.hidden) return;
  const list = el.transcriptList;
  const top = row.offsetTop - list.offsetTop - list.clientHeight * 0.3;
  list.scrollTo({ top: Math.max(0, top), behavior });
}

function renderTranscriptProgress(time) {
  if (transcript.status !== 'ready') return;
  const index = lineIndexAt(time);
  if (index === transcript.index) return;
  transcript.rows[transcript.index]?.classList.remove('current');
  transcript.rows[index]?.classList.add('current');
  if (reading.on) {
    reading.spans[transcript.index]?.classList.remove('now');
    reading.spans[index]?.classList.add('now');
  }
  transcript.index = index;
  if (transcript.follow) scrollToLine(index);
}

// Scrolling the list yourself pauses follow-along until you ask for it back.
function pauseFollow() {
  if (transcript.status !== 'ready' || !transcript.follow) return;
  transcript.follow = false;
  el.transcriptNow.hidden = false;
}

function resumeFollow() {
  transcript.follow = true;
  el.transcriptNow.hidden = true;
  scrollToLine(transcript.index);
}

function runSearch(query) {
  const previous = transcript.hits;
  transcript.query = query;
  const pattern = searchPattern(query);
  transcript.hits = pattern
    ? transcript.lines.reduce((hits, line, i) => {
      pattern.lastIndex = 0;
      if (pattern.test(line.text)) hits.push(i);
      return hits;
    }, [])
    : [];
  // Re-highlight only the rows whose marks change.
  for (const i of new Set([...previous, ...transcript.hits])) {
    const text = transcript.rows[i]?.querySelector('.line-text');
    if (text) highlight(text, transcript.lines[i].text, pattern);
  }
  transcript.rows[transcript.hits[transcript.hit]]?.classList.remove('hit-current');
  transcript.hit = -1;
  if (transcript.hits.length) {
    // Start from the first match at or after the current moment.
    const now = Math.max(0, transcript.index);
    const next = transcript.hits.findIndex((i) => i >= now);
    goToHit(next >= 0 ? next : 0);
  }
  renderHits();
  renderSeekMarks(true);
}

function goToHit(n) {
  const { hits } = transcript;
  if (!hits.length) return;
  transcript.rows[hits[transcript.hit]]?.classList.remove('hit-current');
  transcript.hit = (n + hits.length) % hits.length;
  const row = transcript.rows[hits[transcript.hit]];
  row?.classList.add('hit-current');
  pauseFollow();
  scrollToLine(hits[transcript.hit]);
  renderHits();
}

function renderHits() {
  const { query, hits, hit } = transcript;
  setText(el.transcriptHits, !query ? '' : hits.length ? `${hit + 1}/${hits.length}` : '0');
  el.transcriptHits.classList.toggle('none', !!query && !hits.length);
  el.hitPrev.disabled = el.hitNext.disabled = hits.length < 2;
}

// ---- Reading mode: the transcript as paragraphs; select words to save a quote -------------
const reading = { on: false, spans: [] };

function renderReading() {
  const fragment = document.createDocumentFragment();
  reading.spans = [];
  let c = 0;
  let paragraph = null;
  let count = 0;
  let altParts = [];
  // In dual-language mode each paragraph is followed by its translation.
  const flushAlt = () => {
    if (altParts.length) {
      const alt = document.createElement('p');
      alt.className = 'read-alt';
      alt.textContent = altParts.join(' ');
      fragment.append(alt);
    }
    altParts = [];
  };
  const startParagraph = (line) => {
    flushAlt();
    paragraph = document.createElement('p');
    const time = document.createElement('button');
    time.type = 'button';
    time.className = 'read-time';
    time.dataset.t = String(line.start);
    time.textContent = formatTime(line.start);
    time.setAttribute('aria-label', `Play from ${formatTime(line.start)}`);
    paragraph.append(time);
    fragment.append(paragraph);
    count = 0;
  };
  transcript.lines.forEach((line, i) => {
    let newChapter = false;
    while (c < chapters.list.length && chapters.list[c].start <= line.start + 0.25) {
      flushAlt();
      const heading = document.createElement('h4');
      heading.textContent = chapters.list[c].title || `Chapter ${c + 1}`;
      fragment.append(heading);
      c += 1;
      newChapter = true;
    }
    // A new paragraph at chapters, or after a sentence once a paragraph has 6+ lines.
    const previous = transcript.lines[i - 1]?.text || '';
    if (!paragraph || newChapter || (count >= 6 && /[.?!…]["')\]]?$/.test(previous)) || count >= 10) startParagraph(line);
    const span = document.createElement('span');
    span.dataset.i = String(i);
    span.textContent = `${line.text} `;
    paragraph.append(span);
    reading.spans[i] = span;
    if (transcript.alt?.[i]) altParts.push(transcript.alt[i]);
    count += 1;
  });
  flushAlt();
  el.transcriptRead.replaceChildren(fragment);
  reading.spans[transcript.index]?.classList.add('now');
  requestAnimationFrame(() => scrollReadingTo(transcript.index, 'auto'));
}

function scrollReadingTo(index, behavior = 'smooth') {
  const span = reading.spans[index];
  if (!span || el.paneTranscript.hidden) return;
  const article = el.transcriptRead;
  const top = span.offsetTop - article.offsetTop - article.clientHeight * 0.3;
  article.scrollTo({ top: Math.max(0, top), behavior });
}

function setReading(on) {
  reading.on = !!on;
  setPressed(el.readToggle, reading.on);
  el.transcriptList.hidden = reading.on;
  el.transcriptRead.hidden = !reading.on;
  el.searchBox.hidden = reading.on;
  el.readHint.hidden = !reading.on;
  el.readSave.hidden = true;
  clearSelection();
  if (reading.on && transcript.status === 'ready') renderReading();
  if (!reading.on) requestAnimationFrame(() => scrollToLine(transcript.index, 'auto'));
  try { localStorage.setItem('oneclickyt-reading', reading.on ? '1' : ''); } catch { /* storage blocked */ }
}

// The selected words, and the transcript lines they span.
function readingSelection() {
  const selection = getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!el.transcriptRead.contains(range.commonAncestorContainer)) return null;
  const spans = reading.spans.filter((span) => span && range.intersectsNode(span));
  if (!spans.length) return null;
  const text = selection.toString().replace(/\s+/g, ' ').trim();
  if (text.length < 3) return null;
  return { from: Number(spans[0].dataset.i), to: Number(spans.at(-1).dataset.i), text, rect: range.getBoundingClientRect() };
}

// The floating bar over a selection: Save quote, Save word (for 1–3 words), then a meaning field.
const floatPick = { current: null, wordId: null };

function showFloat(picked, { quote = true } = {}) {
  const words = picked.text.split(/\s+/).filter(Boolean);
  const isWord = words.length <= 3 && picked.text.length <= 40;
  if (!quote && !isWord) return;
  floatPick.current = picked;
  floatPick.wordId = null;
  el.floatQuote.hidden = !quote;
  el.floatWord.hidden = !isWord;
  el.floatMeaning.hidden = true;
  el.floatMeaning.value = '';
  setText(el.floatWordText, words.length === 1 ? `Save “${picked.text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')}”` : 'Save words');
  const box = el.transcriptWrap.getBoundingClientRect();
  const width = 220;
  const left = Math.min(box.width - width / 2 - 4, Math.max(width / 2 + 4, picked.rect.left + picked.rect.width / 2 - box.left));
  const top = Math.max(32, picked.rect.top - box.top - 6);
  el.readSave.style.left = `${left}px`;
  el.readSave.style.top = `${top}px`;
  el.readSave.hidden = false;
}

function placeReadSave() {
  if (!el.floatMeaning.hidden) return; // typing a meaning: keep the bar where it is
  const picked = reading.on ? readingSelection() : null;
  if (!picked) {
    if (reading.on) el.readSave.hidden = true;
    return;
  }
  showFloat(picked);
}

// Line view rows aren't text-selectable (Shift+click selects lines), so a double-click picks the word under the pointer.
function wordAtPoint(event) {
  const range = document.caretRangeFromPoint?.(event.clientX, event.clientY);
  const node = range?.startContainer;
  if (!node || node.nodeType !== Node.TEXT_NODE) return null;
  const text = node.textContent;
  const isWordChar = (ch) => /[\p{L}\p{M}\p{N}'’-]/u.test(ch);
  let start = range.startOffset;
  let end = range.startOffset;
  while (start > 0 && isWordChar(text[start - 1])) start -= 1;
  while (end < text.length && isWordChar(text[end])) end += 1;
  const word = text.slice(start, end).replace(/^['’-]+|['’-]+$/g, '');
  if (!word) return null;
  const wordRange = document.createRange();
  wordRange.setStart(node, start);
  wordRange.setEnd(node, end);
  return { word, rect: wordRange.getBoundingClientRect() };
}

async function saveWord() {
  const picked = floatPick.current;
  if (!picked || !video.id) return;
  const word = picked.text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').slice(0, 60);
  const line = transcript.lines[picked.from];
  const vocab = (await api.getLocal('vocab')) || { items: [] };
  const known = vocab.items.find((v) => v.videoId === video.id && fold(v.word) === fold(word));
  if (known) {
    toast(`“${word}” is already in your words`);
    el.readSave.hidden = true;
    return;
  }
  const entry = {
    id: crypto.randomUUID().slice(0, 12), word, sentence: line.text, alt: transcript.alt?.[picked.from] || '',
    lang: transcript.tracks[transcript.track]?.lang || '', videoId: video.id, title: video.title,
    t: Math.floor(line.start), meaning: '', addedAt: Date.now()
  };
  vocab.items = [...vocab.items, entry].slice(-2000);
  await api.setLocal('vocab', vocab);
  floatPick.wordId = entry.id;
  getSelection()?.removeAllRanges();
  // Ask for the meaning right away (optional).
  el.floatQuote.hidden = true;
  el.floatWord.hidden = true;
  el.floatMeaning.hidden = false;
  el.floatMeaning.placeholder = `Meaning of “${word}” (optional) · Enter`;
  el.floatMeaning.focus();
  toast(`Saved “${word}” to your words`);
}

async function saveMeaning() {
  const meaning = el.floatMeaning.value.trim();
  const id = floatPick.wordId;
  el.readSave.hidden = true;
  el.floatMeaning.hidden = true;
  if (!meaning || !id) return;
  const vocab = (await api.getLocal('vocab')) || { items: [] };
  const entry = vocab.items.find((v) => v.id === id);
  if (!entry) return;
  entry.meaning = meaning.slice(0, 200);
  entry.editedAt = Date.now(); // tells sync this copy is newer
  await api.setLocal('vocab', vocab);
  toast('Meaning saved — you’ll review it in the library');
}

function saveReadQuote() {
  const picked = readingSelection();
  if (!picked) return;
  const start = transcript.lines[picked.from].start;
  const end = Math.ceil(lineEnd(picked.to));
  addNote(start, `“${picked.text.slice(0, 1000)}”`, { end });
  getSelection().removeAllRanges();
  el.readSave.hidden = true;
  toast(`Quote saved · ${formatRange(start, end)}`);
}

function bindReading() {
  el.readToggle.addEventListener('click', () => setReading(!reading.on));
  el.transcriptRead.addEventListener('click', (event) => {
    const time = event.target instanceof Element ? event.target.closest('.read-time') : null;
    if (!time) return;
    seekTo(Number(time.dataset.t));
    transcript.follow = true;
    el.transcriptNow.hidden = true;
  });
  // Scrolling or starting a selection yourself stops following playback, so the text holds still.
  ['wheel', 'touchmove'].forEach((type) => el.transcriptRead.addEventListener(type, () => {
    pauseFollow();
    el.readSave.hidden = true;
  }, { passive: true }));
  el.transcriptRead.addEventListener('pointerdown', (event) => {
    if (!(event.target instanceof Element && event.target.closest('.read-time'))) pauseFollow();
  });
  document.addEventListener('selectionchange', () => {
    if (reading.on) requestAnimationFrame(placeReadSave);
  });
  // Keep the selection while pressing the buttons.
  [el.floatQuote, el.floatWord].forEach((btn) => btn.addEventListener('mousedown', (event) => event.preventDefault()));
  el.floatQuote.addEventListener('click', saveReadQuote);
  el.floatWord.addEventListener('click', saveWord);
  el.floatMeaning.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Enter') saveMeaning();
    if (event.key === 'Escape') {
      el.floatMeaning.value = '';
      saveMeaning();
    }
  });
  el.floatMeaning.addEventListener('blur', () => setTimeout(saveMeaning, 100));
  // Double-click a word in the line view to save it.
  el.transcriptList.addEventListener('dblclick', (event) => {
    const row = event.target instanceof Element ? event.target.closest('.line') : null;
    if (!row || !event.target.closest('.line-text, .line-alt')) return;
    const hit = wordAtPoint(event);
    if (!hit) return;
    const i = Number(row.dataset.i);
    showFloat({ from: i, to: i, text: hit.word, rect: hit.rect }, { quote: false });
  });
  el.transcriptList.addEventListener('wheel', () => { if (el.floatMeaning.hidden) el.readSave.hidden = true; }, { passive: true });
  let saved = '';
  try { saved = localStorage.getItem('oneclickyt-reading') || ''; } catch { /* storage blocked */ }
  if (saved) setReading(true);
}

// ---- Selecting a passage: Shift+click a second line ----------------------------
const lineEnd = (i) => transcript.lines[i + 1]?.start ?? transcript.lines[i].start + 4;

function selectLines(from, to) {
  const [a, b] = from <= to ? [from, to] : [to, from];
  transcript.selection = { from: a, to: b };
  pauseFollow();
  renderSelection();
}

function clearSelection() {
  if (!transcript.selection) return;
  transcript.selection = null;
  renderSelection();
}

let selectedRows = [];
function renderSelection() {
  selectedRows.forEach((row) => row.classList.remove('selected'));
  selectedRows = [];
  const selection = transcript.selection;
  el.selBar.hidden = !selection;
  el.transcriptFoot.hidden = !!selection;
  // The "Back to now" pill would cover the selected lines.
  el.transcriptNow.hidden = !!selection || transcript.follow || transcript.status !== 'ready';
  if (!selection) return;
  for (let i = selection.from; i <= selection.to; i += 1) {
    const row = transcript.rows[i];
    if (row) {
      row.classList.add('selected');
      selectedRows.push(row);
    }
  }
  const count = selection.to - selection.from + 1;
  const start = transcript.lines[selection.from].start;
  setText(el.selInfo, `${count} line${count === 1 ? '' : 's'}\n${formatRange(start, Math.ceil(lineEnd(selection.to)))}`);
}

function selectedText({ stamps }) {
  const { from, to } = transcript.selection;
  const lines = transcript.lines.slice(from, to + 1);
  return stamps
    ? lines.map((l) => `[${formatTime(l.start)}] ${l.text}`).join('\n')
    : lines.map((l) => l.text).join(' ');
}

function saveSelectionAsClip() {
  if (!transcript.selection) return;
  const { from, to } = transcript.selection;
  const start = transcript.lines[from].start;
  const end = Math.ceil(lineEnd(to));
  addNote(start, `“${selectedText({ stamps: false })}”`, { end });
  toast(`Saved as a clip in notes · ${formatRange(start, end)}`);
  clearSelection();
}

function transcriptExport({ markdown }) {
  const stamps = el.transcriptStamps.checked;
  const track = transcript.tracks[transcript.track];
  const out = markdown
    ? [`# ${video.title || 'YouTube video'}`, '', `${video.author ? `${video.author} · ` : ''}https://youtu.be/${video.id}${track ? ` · ${track.name}` : ''}`, '']
    : [];
  let c = 0;
  let paragraph = [];
  const flush = () => {
    if (paragraph.length) out.push(paragraph.join(' '), '');
    paragraph = [];
  };
  transcript.lines.forEach((line) => {
    while (c < chapters.list.length && chapters.list[c].start <= line.start + 0.25) {
      flush();
      const title = chapters.list[c].title || `Chapter ${c + 1}`;
      out.push(markdown ? `## ${title}` : title.toUpperCase(), '');
      c += 1;
    }
    if (stamps) {
      const stamp = markdown ? `[${formatTime(line.start)}](${momentLink(line.start)})` : `[${formatTime(line.start)}]`;
      out.push(`${stamp} ${line.text}`);
      const alt = transcript.alt?.[transcript.lines.indexOf(line)];
      if (alt) out.push(markdown ? `  *${alt}*` : `  ↳ ${alt}`);
    } else {
      paragraph.push(line.text);
      if (paragraph.length >= 6 && /[.?!]$/.test(line.text)) flush();
    }
  });
  flush();
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

function downloadText(text, filename, type = 'text/markdown') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const safeName = (name) => (name || 'video').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80);

function bindTranscript() {
  el.contentsModes.forEach((btn) => btn.addEventListener('click', () => setContentsMode(btn.dataset.contents)));

  el.transcriptList.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const row = target?.closest('.line');
    if (!row) return;
    const i = Number(row.dataset.i);
    const line = transcript.lines[i];
    if (target.closest('.line-shadow')) {
      startShadowing(i);
      return;
    }
    if (target.closest('.line-note')) {
      addNote(line.start, `“${line.text}”`);
      toast(`Quoted into notes at ${formatTime(line.start)}`);
      return;
    }
    // Shift+click selects a passage from the last line you clicked (or the current one).
    if (event.shiftKey) {
      event.preventDefault();
      selectLines(transcript.anchor ?? Math.max(0, transcript.index), i);
      return;
    }
    clearSelection();
    transcript.anchor = i;
    seekTo(line.start);
    transcript.follow = true;
    el.transcriptNow.hidden = true;
  });
  el.selNote.addEventListener('click', saveSelectionAsClip);
  el.selCopy.addEventListener('click', () => {
    const count = transcript.selection.to - transcript.selection.from + 1;
    copyText(selectedText({ stamps: el.transcriptStamps.checked }), `Copied ${count} line${count === 1 ? '' : 's'}`);
  });
  el.selClear.addEventListener('click', clearSelection);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && transcript.selection && !el.paneTranscript.hidden) {
      event.preventDefault();
      clearSelection();
    }
  });
  ['wheel', 'touchmove'].forEach((type) =>
    el.transcriptList.addEventListener(type, pauseFollow, { passive: true }));
  el.transcriptList.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) pauseFollow();
  });
  el.transcriptNow.addEventListener('click', resumeFollow);

  let searchTimer;
  el.transcriptSearch.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => runSearch(el.transcriptSearch.value.trim()), 120);
  });
  el.transcriptSearch.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (el.transcriptSearch.value.trim() !== transcript.query) runSearch(el.transcriptSearch.value.trim());
      else goToHit(transcript.hit + (event.shiftKey ? -1 : 1));
    } else if (event.key === 'Escape') {
      event.preventDefault();
      if (el.transcriptSearch.value) {
        el.transcriptSearch.value = '';
        runSearch('');
        resumeFollow();
      } else {
        el.transcriptSearch.blur();
      }
    }
  });
  el.hitPrev.addEventListener('click', () => goToHit(transcript.hit - 1));
  el.hitNext.addEventListener('click', () => goToHit(transcript.hit + 1));

  el.transcriptLang.addEventListener('change', () => {
    const track = transcript.tracks[Number(el.transcriptLang.value)];
    if (!track) return;
    try { localStorage.setItem('oneclickyt-transcript-lang', JSON.stringify({ lang: track.lang, kind: track.kind })); } catch { /* storage blocked */ }
    el.transcriptSearch.value = '';
    transcript.query = '';
    transcript.hits = [];
    loadTranscript({ lang: track.lang, kind: track.kind });
  });
  el.transcriptRetry.addEventListener('click', () => {
    transcript.attempts = 0;
    loadTranscript();
  });

  try { el.transcriptStamps.checked = localStorage.getItem('oneclickyt-transcript-stamps') !== 'false'; } catch { /* storage blocked */ }
  el.transcriptStamps.addEventListener('change', () => {
    try { localStorage.setItem('oneclickyt-transcript-stamps', String(el.transcriptStamps.checked)); } catch { /* storage blocked */ }
  });
  el.transcriptCopy.addEventListener('click', () =>
    copyText(transcriptExport({ markdown: false }), `Transcript copied · ${transcript.lines.length} lines`));
  el.transcriptDownload.addEventListener('click', () => {
    downloadText(transcriptExport({ markdown: true }), `${safeName(video.title)} — transcript.md`);
    toast('Transcript saved to Downloads');
  });

  let saved = 'chapters';
  try { saved = localStorage.getItem('oneclickyt-contents') || 'chapters'; } catch { /* storage blocked */ }
  setContentsMode(saved);
}

// ---------------------------------------------------------------------------
// Playlist planner: total length, what's left, time at your speed, daily pace
// ---------------------------------------------------------------------------
const planner = { data: null, speed: null, liveSpeed: 1, root: null, ui: null, loadedAt: 0, lastCurrent: -2 };

function formatSpan(seconds) {
  const m = Math.round((seconds || 0) / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
}

function mountPlanner(container) {
  if (!planner.root) {
    planner.root = el.plannerTemplate.content.firstElementChild.cloneNode(true);
    const q = (selector) => planner.root.querySelector(selector);
    planner.ui = {
      title: q('#planner-title'), pos: q('#planner-pos'), total: q('#planner-total'), left: q('#planner-left'),
      leftLabel: q('#planner-left-label'), at: q('#planner-at'), atLabel: q('#planner-at-label'),
      speeds: [...planner.root.querySelectorAll('[data-plan-speed]')], date: q('#planner-date'),
      pace: q('#planner-pace'), list: q('#planner-list'), note: q('#planner-note')
    };
    planner.ui.speeds.forEach((btn) => btn.addEventListener('click', () => {
      planner.speed = Number(btn.dataset.planSpeed);
      renderPlanner();
    }));
    planner.ui.date.min = new Date().toLocaleDateString('en-CA');
    planner.ui.date.addEventListener('change', () => {
      try { localStorage.setItem(`oneclickyt-plan-${planner.data?.id}`, planner.ui.date.value); } catch { /* storage blocked */ }
      renderPlanner();
    });
    planner.ui.list.addEventListener('click', (event) => {
      const row = event.target instanceof Element ? event.target.closest('li') : null;
      if (!row) return;
      command('openPlaylistItem', { index: Number(row.dataset.i) }, 'Couldn’t open that video');
      setTimeout(loadPlaylist, 1500);
    });
  }
  if (planner.root.parentElement !== container) container.append(planner.root);
}

async function loadPlaylist() {
  planner.loadedAt = Date.now();
  let response = null;
  try { response = await api.send('getPlaylist'); } catch { /* tab busy */ }
  const previousId = planner.data?.id;
  planner.data = response?.playlist || null;
  if (planner.data && planner.data.id !== previousId && planner.ui) {
    let saved = '';
    try { saved = localStorage.getItem(`oneclickyt-plan-${planner.data.id}`) || ''; } catch { /* storage blocked */ }
    planner.ui.date.value = saved;
  }
  renderPlanner();
}

function showIdlePlanner() {
  el.emptyPlanner.hidden = false;
  mountPlanner(el.emptyPlanner);
  if (Date.now() - planner.loadedAt > 4000) loadPlaylist();
}

function renderPlanner() {
  const ui = planner.ui;
  const data = planner.data;
  if (!ui) return;
  if (!data || !data.items.length) {
    setText(ui.title, 'Playlist');
    setText(ui.pace, 'The playlist is still loading on the page…');
    ui.list.replaceChildren();
    return;
  }
  const items = data.items;
  const known = items.filter((item) => item.duration !== null);
  const knownTotal = known.reduce((sum, item) => sum + item.duration, 0);
  const average = known.length ? knownTotal / known.length : 0;
  const unloaded = Math.max(0, data.total - items.length);
  const total = knownTotal + average * (items.length - known.length + unloaded);
  // What's left: from the current video on, minus what you've already watched of each.
  const start = data.position > 0 ? data.position - 1 : 0;
  let left = average * unloaded;
  let leftCount = unloaded;
  items.forEach((item, i) => {
    if (i < start) return;
    const length = item.duration ?? average;
    const remaining = item.watched >= 90 ? 0 : length * (1 - (item.watched || 0) / 100);
    left += remaining;
    if (remaining > 0) leftCount += 1;
  });
  const speed = planner.speed ?? (Math.round((planner.liveSpeed || 1) * 100) / 100);
  const at = left / speed;

  setText(ui.title, data.title || 'Playlist');
  ui.title.title = data.title || '';
  setText(ui.pos, data.position ? `${data.position} / ${data.total}` : `${data.total} videos`);
  setText(ui.total, formatSpan(total));
  setText(ui.left, formatSpan(left));
  setText(ui.leftLabel, `left · ${leftCount} video${leftCount === 1 ? '' : 's'}`);
  setText(ui.at, formatSpan(at));
  setText(ui.atLabel, `at ${speed}×`);
  ui.speeds.forEach((btn) => setPressed(btn, Math.abs(Number(btn.dataset.planSpeed) - speed) < 0.01));

  // Pace: how much to watch each day to finish by the chosen date (end of that day).
  let pace = 'Pick a date to see how much to watch each day.';
  if (ui.date.value) {
    const end = new Date(`${ui.date.value}T23:59:59`);
    const days = Math.ceil((end - new Date()) / 86400000);
    if (days < 1) pace = 'Pick a date from today on.';
    else if (left <= 0) pace = '<b>Done</b> — nothing left to watch.';
    else {
      const label = end.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
      pace = `<b>≈ ${formatSpan(at / days)} a day</b> for ${days} day${days === 1 ? '' : 's'} to finish by ${label}`;
    }
  }
  // Built only from numbers and a formatted date.
  if (ui.pace.innerHTML !== pace) ui.pace.innerHTML = pace;

  const fragment = document.createDocumentFragment();
  items.forEach((item, i) => {
    const li = document.createElement('li');
    li.dataset.i = String(i);
    li.classList.toggle('current', !!item.current);
    li.classList.toggle('done', item.watched >= 90);
    li.title = item.watched ? `${item.title} · ${item.watched}% watched` : item.title;
    const n = document.createElement('span');
    n.className = 'n';
    if (item.watched >= 90) n.innerHTML = '<svg><use href="#i-check"/></svg>';
    else n.textContent = String(i + 1);
    const t = document.createElement('span');
    t.className = 't';
    t.textContent = item.title || `Video ${i + 1}`;
    const d = document.createElement('span');
    d.className = 'd';
    d.textContent = item.duration !== null ? formatTime(item.duration) : '–';
    li.append(n, t, d);
    fragment.append(li);
  });
  const scrollTop = ui.list.scrollTop;
  ui.list.replaceChildren(fragment);
  ui.list.scrollTop = scrollTop;
  // Bring the current video into view when it changes.
  const currentIndex = items.findIndex((item) => item.current);
  if (currentIndex !== planner.lastCurrent) {
    planner.lastCurrent = currentIndex;
    ui.list.children[currentIndex]?.scrollIntoView({ block: 'nearest' });
  }
  ui.note.hidden = !unloaded;
  if (unloaded) setText(ui.note, `${items.length} of ${data.total} loaded — the rest are estimated from the average length.`);
}

// Keep the planner fresh while it's on screen (progress and the current video change).
setInterval(() => {
  const onScreen = !document.hidden && planner.root?.isConnected && (!el.panePlaylist.hidden || !el.emptyPlanner.hidden);
  if (onScreen && Date.now() - planner.loadedAt > 4000) loadPlaylist();
}, 1000);

// ---------------------------------------------------------------------------
// Daily watch time and goal
// ---------------------------------------------------------------------------
const goal = { settings: null, today: 0, days: {}, log: {} };
const RING_SMALL = 2 * Math.PI * 7.5;
const RING_BIG = 2 * Math.PI * 27;

function renderWatchToday(seconds) {
  if (Number.isFinite(seconds)) goal.today = seconds;
  const target = (goal.settings?.dailyGoal || 0) * 60;
  const ratio = target ? Math.min(1, goal.today / target) : 0;
  const met = !!target && goal.today >= target;
  setText(el.goalBtnText, target ? `${formatSpan(goal.today)}/${formatSpan(target)}` : formatSpan(goal.today));
  el.goalBtn.classList.toggle('met', met);
  el.goalMini.style.strokeDasharray = String(RING_SMALL);
  el.goalMini.style.strokeDashoffset = String(RING_SMALL * (1 - (target ? ratio : 0)));
  if (el.goalSheet.matches(':popover-open')) renderGoalSheet();
}

function renderGoalSheet() {
  const target = (goal.settings.dailyGoal || 0) * 60;
  const ratio = target ? Math.min(1, goal.today / target) : 0;
  el.goalSheet.classList.toggle('met', !!target && goal.today >= target);
  el.goalRing.style.strokeDasharray = String(RING_BIG);
  el.goalRing.style.strokeDashoffset = String(RING_BIG * (1 - ratio));
  setText(el.goalToday, formatSpan(goal.today));
  setText(el.goalOf, target ? `of ${formatSpan(target)} goal · ${Math.round((goal.today / target) * 100)}%` : 'watched today · no goal set');

  // Last 7 days, today last.
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toLocaleDateString('en-CA');
    days.push({ label: d.toLocaleDateString([], { weekday: 'narrow' }), seconds: i === 0 ? goal.today : goal.days[key] || 0, today: i === 0 });
  }
  const max = Math.max(target, ...days.map((d) => d.seconds), 60);
  const bars = days.map((day) => {
    const bar = document.createElement('div');
    bar.className = 'goal-bar';
    bar.classList.toggle('today', day.today);
    bar.classList.toggle('over', !!target && day.seconds >= target && !day.today);
    bar.title = `${formatSpan(day.seconds)}${day.today ? ' today' : ''}`;
    const fill = document.createElement('i');
    fill.style.height = `${Math.max(2, (day.seconds / max) * 58)}px`;
    const label = document.createElement('span');
    label.textContent = day.label;
    bar.append(fill, label);
    return bar;
  });
  if (target) {
    const line = document.createElement('div');
    line.className = 'goal-line';
    line.style.bottom = `${(target / max) * 58 + 18}px`;
    line.title = `Goal ${formatSpan(target)}`;
    bars.push(line);
  }
  el.goalBars.replaceChildren(...bars);
  const weekTotal = days.reduce((sum, d) => sum + d.seconds, 0);
  setText(el.goalWeek, `This week ${formatSpan(weekTotal)}`);
  renderReport(weekTotal);
}

// ---- Weekly report: channels and topics, from OneClickYT's own watch log -------------------
const REPORT_STOP = new Set(('a an and are as at be but by for from how i in into is it its my of on or the this to was what ' +
  'when why with you your vs part official video full new best top episode ep ft feat').split(' '));

function renderReport(weekTotal) {
  // Last week (the 7 days before these) for the trend line.
  let lastWeek = 0;
  for (let i = 7; i < 14; i += 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    lastWeek += goal.days[d.toLocaleDateString('en-CA')] || 0;
  }
  let trend = '';
  if (lastWeek > 60 && weekTotal > 0) {
    const change = Math.round(((weekTotal - lastWeek) / lastWeek) * 100);
    trend = change === 0 ? 'About the same as last week.'
      : `<b class="${change > 0 ? 'up' : 'down'}">${change > 0 ? '▲' : '▼'} ${Math.abs(change)}%</b> vs last week (${formatSpan(lastWeek)})`;
  } else if (weekTotal > 0) {
    trend = `About <b>${formatSpan(weekTotal / 7)}</b> a day on average.`;
  }
  if (el.reportTrend.innerHTML !== trend) el.reportTrend.innerHTML = trend; // numbers only

  const channels = new Map();
  const topics = new Map();
  for (let i = 0; i < 7; i += 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    for (const entry of Object.values(goal.log[d.toLocaleDateString('en-CA')]?.videos || {})) {
      const name = entry.c || 'Unknown channel';
      channels.set(name, (channels.get(name) || 0) + entry.s);
      const words = new Set(fold(entry.t).split(/[^\p{L}\p{M}\p{N}']+/u)
        .filter((w) => w && !REPORT_STOP.has(w) && !/^\d+$/.test(w) && (w.length >= 3 || /[^\x00-\x7f]/.test(w))));
      for (const word of words) {
        const topic = topics.get(word) || { seconds: 0, titles: new Set() };
        topic.seconds += entry.s;
        topic.titles.add(entry.t);
        topics.set(word, topic);
      }
    }
  }
  const topChannels = [...channels].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const max = topChannels[0]?.[1] || 1;
  if (!topChannels.length) {
    const empty = document.createElement('li');
    empty.className = 'report-empty';
    empty.textContent = 'Watch a few videos and your top channels show up here.';
    el.reportChannels.replaceChildren(empty);
  } else {
    el.reportChannels.replaceChildren(...topChannels.map(([name, seconds]) => {
      const li = document.createElement('li');
      li.style.setProperty('--w', `${Math.max(6, (seconds / max) * 100)}%`);
      const label = document.createElement('span');
      label.textContent = name;
      const time = document.createElement('b');
      time.textContent = formatSpan(seconds);
      li.append(label, time);
      return li;
    }));
  }
  // Words shared by several videos are real topics; from a one-off title, keep only its first word.
  const usedTitles = new Set();
  const topTopics = [];
  for (const [word, topic] of [...topics].sort((a, b) => b[1].titles.size - a[1].titles.size || b[1].seconds - a[1].seconds)) {
    if (topTopics.length >= 8) break;
    if (topic.titles.size === 1) {
      const [title] = topic.titles;
      if (usedTitles.has(title)) continue;
      usedTitles.add(title);
    }
    topTopics.push([word, topic.seconds]);
  }
  el.reportTopics.replaceChildren(...topTopics.map(([word, seconds]) => {
    const chip = document.createElement('span');
    chip.textContent = word;
    const time = document.createElement('b');
    time.textContent = formatSpan(seconds);
    chip.append(time);
    return chip;
  }));
}

async function refreshWatchHistory() {
  await api.send('flushWatchTime').catch(() => {});
  const [stored, log] = await Promise.all([api.getLocal('watchTime'), api.getLocal('watchLog')]);
  goal.days = stored?.days || {};
  goal.log = log || {};
  const todayKey = new Date().toLocaleDateString('en-CA');
  goal.today = Math.max(goal.today, goal.days[todayKey] || 0);
  renderWatchToday();
  renderGoalSheet();
}

function bindGoal(settings) {
  goal.settings = settings;
  el.goalSelect.value = String(settings.dailyGoal || 0);
  el.goalActions.forEach((btn) => setPressed(btn, btn.dataset.goalAction === (settings.goalAction || 'remind')));
  el.goalSheet.addEventListener('toggle', (event) => { if (event.newState === 'open') refreshWatchHistory(); });
  el.goalSelect.addEventListener('change', () => {
    settings.dailyGoal = Number(el.goalSelect.value);
    api.setSetting('dailyGoal', settings.dailyGoal);
    renderWatchToday();
    toast(settings.dailyGoal ? `Daily goal: ${el.goalSelect.selectedOptions[0].text}` : 'No daily goal');
  });
  el.goalActions.forEach((btn) => btn.addEventListener('click', () => {
    settings.goalAction = btn.dataset.goalAction;
    el.goalActions.forEach((b) => setPressed(b, b === btn));
    api.setSetting('goalAction', settings.goalAction);
  }));
  renderWatchToday(0);
  api.getLocal('watchTime').then((stored) => {
    goal.days = stored?.days || {};
    renderWatchToday(Math.max(goal.today, goal.days[new Date().toLocaleDateString('en-CA')] || 0));
  });
}

// ---------------------------------------------------------------------------
// Dual-language transcript: a second caption track, or YouTube's machine translation
// ---------------------------------------------------------------------------
function savedDual() {
  try { return JSON.parse(localStorage.getItem('oneclickyt-dual')) || null; } catch { return null; }
}

function renderDualSelect() {
  const select = el.transcriptDual;
  const primary = transcript.tracks[transcript.track];
  const options = [new Option('2nd lang', '')];
  const own = transcript.tracks.filter((t, i) => i !== transcript.track && !t.kind);
  if (own.length) {
    const group = document.createElement('optgroup');
    group.label = 'Captions';
    own.forEach((t) => group.append(new Option(t.name, `track:${t.lang}`)));
    options.push(group);
  }
  if (transcript.translations.length) {
    const group = document.createElement('optgroup');
    group.label = 'Translate (YouTube)';
    // Your browser's language first.
    const mine = navigator.language.split('-')[0];
    const list = [...transcript.translations].sort((a, b) => (b.lang === mine) - (a.lang === mine) || a.name.localeCompare(b.name));
    list.filter((l) => l.lang !== primary?.lang).forEach((l) => group.append(new Option(l.name, `tl:${l.lang}`)));
    options.push(group);
  }
  select.replaceChildren(...options);
  const saved = savedDual();
  select.value = saved ? `${saved.mode}:${saved.lang}` : '';
  if (select.value === '' && saved) select.value = '';
  select.disabled = options.length < 2;
}

async function loadSecondLanguage(choice) {
  const primary = transcript.tracks[transcript.track];
  const id = transcript.videoId;
  if (!choice || !primary) {
    transcript.alt = null;
    renderTranscript();
    return;
  }
  const request = choice.mode === 'tl'
    ? { lang: choice.lang, translateFrom: { lang: primary.lang, kind: primary.kind } }
    : { lang: choice.lang, kind: '' };
  let response = null;
  try { response = await api.send('getSecondTrack', request); } catch { /* tab busy */ }
  if (transcript.videoId !== id) return;
  if (!response?.ok) {
    toast('Couldn’t load that language for this video', { error: true });
    return;
  }
  transcript.alt = alignLines(transcript.lines, response.lines);
  renderTranscript();
}

// Give each line of the main track the second-language text that starts during it.
function alignLines(primary, second) {
  const alt = primary.map(() => []);
  let p = 0;
  for (const line of second) {
    while (p + 1 < primary.length && primary[p + 1].start <= line.start + 0.25) p += 1;
    alt[p].push(line.text);
  }
  return alt.map((parts) => parts.join(' '));
}

// ---------------------------------------------------------------------------
// Auto chapters: from pauses and topic changes in the transcript (for videos without any)
// ---------------------------------------------------------------------------
const CHAPTER_STOP = new Set(('about after again also and any are because been before being but can come could did does doing ' +
  'down each even every first from going gonna have here how into just know like little look make many more most much need now ' +
  'okay one only other our out over really right said same see should some something still such take than that the their them ' +
  'then there these they thing things think this those through time very want was way well were what when where which while who ' +
  'why will with would yeah you your actually basically kind lot let talk going get got also whether last another ' +
  'around maybe quite enough different instead pretty doesn isn aren wasn didn thats theres heres').split(' '));

function autoChapters(lines, duration) {
  if (lines.length < 12 || !duration) return [];
  const count = Math.min(12, Math.max(3, Math.round(duration / 240)));
  const span = duration / count;
  const starts = [0];
  // Near each evenly spaced target, cut at the longest pause after a finished sentence.
  for (let k = 1; k < count; k += 1) {
    const target = k * span;
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 1; i < lines.length; i += 1) {
      const distance = Math.abs(lines[i].start - target);
      if (distance > span * 0.35) continue;
      const gap = lines[i].start - lines[i - 1].start;
      const sentence = /[.?!…]["')\]]?$/.test(lines[i - 1].text) ? 2 : 0;
      const score = gap + sentence - (distance / span) * 3;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best > 0 && lines[best].start - lines[starts.at(-1)].start >= 60) starts.push(best);
  }
  // Titles: the words most particular to each part (frequent there, rare elsewhere).
  const segments = starts.map((from, n) => lines.slice(from, starts[n + 1] ?? lines.length));
  const counts = segments.map((segment) => {
    const words = new Map();
    for (const line of segment) {
      for (const word of fold(line.text).split(/[^\p{L}\p{M}\p{N}']+/u)) {
        if (word.length < 4 && !/[^\x00-\x7f]/.test(word)) continue;
        if (CHAPTER_STOP.has(word) || /^\d+$/.test(word)) continue;
        words.set(word, (words.get(word) || 0) + 1);
      }
    }
    return words;
  });
  const used = new Set();
  return segments.map((segment, n) => {
    // Words found in every part say nothing about this one (idf = 0), so they drop out.
    const scored = [...counts[n]]
      .map(([word, tf]) => [word, tf * Math.log(segments.length / counts.filter((c) => c.has(word)).length)])
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([word]) => word[0].toUpperCase() + word.slice(1));
    const words = segment[0].text.replace(/^[^\p{L}\p{N}]+/u, '').split(' ').slice(0, 7).join(' ');
    let title = scored.length >= 2 ? scored.join(' · ') : '';
    if (!title || used.has(title)) title = words.length > 48 ? `${words.slice(0, 46)}…` : words;
    used.add(title);
    return { start: n === 0 ? 0 : segment[0].start, title, auto: true };
  });
}

async function makeAutoChapters() {
  const id = video.id;
  el.autoChapters.disabled = true;
  setText(el.autoChaptersNote, 'Reading the transcript…');
  if (transcript.status !== 'ready' || transcript.videoId !== id) await loadTranscript();
  el.autoChapters.disabled = false;
  if (video.id !== id) return;
  if (transcript.status !== 'ready') {
    setText(el.autoChaptersNote, 'This video has no transcript to make chapters from.');
    return;
  }
  const list = autoChapters(transcript.lines, clock.duration);
  if (!list.length) {
    setText(el.autoChaptersNote, 'The transcript is too short to split into chapters.');
    return;
  }
  try { localStorage.setItem(`oneclickyt-autoch-${id}`, JSON.stringify(list)); } catch { /* storage blocked */ }
  useAutoChapters(list);
  toast(`Made ${list.length} chapters from the transcript`);
}

function useAutoChapters(list) {
  chapters.list = list;
  renderChapters();
  renderSeekMarks(true);
  if (transcript.status === 'ready') renderTranscript();
}

function bindAutoChapters() {
  el.autoChapters.addEventListener('click', makeAutoChapters);
  el.autoChaptersClear.addEventListener('click', () => {
    try { localStorage.removeItem(`oneclickyt-autoch-${video.id}`); } catch { /* storage blocked */ }
    chapters.list = [];
    renderChapters();
    renderSeekMarks(true);
    if (transcript.status === 'ready') renderTranscript();
    setText(el.autoChaptersNote, 'A rough guide, made on your computer from pauses and topic changes.');
  });
  el.transcriptDual.addEventListener('change', () => {
    const [mode, lang] = el.transcriptDual.value.split(':');
    const choice = mode ? { mode, lang } : null;
    try { localStorage.setItem('oneclickyt-dual', choice ? JSON.stringify(choice) : ''); } catch { /* storage blocked */ }
    loadSecondLanguage(choice);
    if (choice) toast(`Second language: ${el.transcriptDual.selectedOptions[0].text}`);
  });
}

// ---------------------------------------------------------------------------
// Shadowing practice: hear a line slower, then say it yourself, a few times
// ---------------------------------------------------------------------------
function shadowPrefs() {
  const defaults = { times: 3, rate: 0.75, check: false };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem('oneclickyt-shadow') || '{}') }; } catch { return defaults; }
}

function setShadowPrefs(change, { quiet = false } = {}) {
  const next = { ...shadowPrefs(), ...change };
  try { localStorage.setItem('oneclickyt-shadow', JSON.stringify(next)); } catch { /* storage blocked */ }
  if (!quiet) toast(`Shadowing: ${next.times} times at ${next.rate}×`);
  if (!quiet && transcript.status === 'ready') renderTranscript();
}

// A practice run: the content script plays the line and sends each phase (listen / speak /
// done / stopped); this card follows it. With "Check" on, your turn is recorded (to play
// back), timed (your pace against the speaker's), and, where the browser has a speech service,
// turned into words and lined up with the line's words.
const practice = {
  index: -1, line: null, length: 0, lang: '', phase: '', round: 0, times: 0, best: null, tries: 0,
  mic: null, attempt: null, lastUrl: '', hideTimer: null, lineId: '', history: null
};

// ---- Speaking history: each practised line's tries and best score (local `speech`) ----
// A line scored under 70 % goes into spaced review by itself (unless you took it out);
// the Review pill on the card puts any line there, or takes it out.
const SPEECH_LIMIT = 500;
async function loadSpeech() {
  const speech = (await api.getLocal('speech')) || { items: [] };
  return Array.isArray(speech.items) ? speech : { items: [] };
}
async function saveSpeech(speech) {
  // Keep every saved line, then the most recently practised others.
  const saved = speech.items.filter((x) => x.saved);
  const rest = speech.items.filter((x) => !x.saved).sort((a, b) => (b.practicedAt || 0) - (a.practicedAt || 0));
  speech.items = [...saved, ...rest].slice(0, Math.max(SPEECH_LIMIT, saved.length));
  await api.setLocal('speech', speech);
}
function renderPracticeHistory() {
  const item = practice.history;
  const best = item?.best;
  el.shadowBest.hidden = !item?.tries && !item?.saved;
  el.shadowBest.textContent = item?.tries
    ? `${best != null ? `Your best so far: ${best}%` : 'No score yet'} · practised ${item.tries} time${item.tries === 1 ? '' : 's'}${item.saved ? ' · in review' : ''}`
    : item?.saved ? 'In review' : '';
  el.shadowBest.title = item ? `Practised ${item.tries} time${item.tries === 1 ? '' : 's'}${best != null ? ` · best ${best}%` : ''}` : '';
  el.shadowSave.setAttribute('aria-pressed', String(!!item?.saved));
  el.shadowSave.title = item?.saved ? 'In spaced review — click to take it out' : 'Bring this line back in spaced review to say it again';
  el.shadowSave.setAttribute('aria-label', item?.saved ? 'In review — take this line out' : 'Practise this line again in review');
}
function newSpeechItem() {
  const { line, index } = practice;
  return {
    id: practice.lineId, videoId: video.id, title: video.title, author: video.author, t: line.start,
    end: lineEnd(index), text: line.text, lang: practice.lang, tries: 0, best: null, saved: false
  };
}
async function recordPractice(score) {
  if (!practice.lineId || !video.id) return;
  const speech = await loadSpeech();
  let item = speech.items.find((x) => x.id === practice.lineId);
  if (!item) speech.items.push(item = newSpeechItem());
  item.tries += 1;
  item.practicedAt = Date.now();
  let autoSaved = false;
  if (score !== null) {
    item.last = score;
    item.best = Math.max(item.best ?? 0, score);
    if (score < 70 && !item.saved && !item.dismissed) {
      Object.assign(item, { saved: true, savedAt: Date.now() });
      autoSaved = true;
    }
  }
  await saveSpeech(speech);
  practice.history = item;
  renderPracticeHistory();
  if (autoSaved) toast('This one goes into review — you’ll practise it again tomorrow');
}
async function togglePracticeSave() {
  if (!practice.lineId) return;
  const speech = await loadSpeech();
  let item = speech.items.find((x) => x.id === practice.lineId);
  if (!item) speech.items.push(item = newSpeechItem());
  item.saved = !item.saved;
  if (item.saved) Object.assign(item, { savedAt: Date.now(), dismissed: false });
  else item.dismissed = true; // don't put it back by itself
  await saveSpeech(speech);
  practice.history = item;
  renderPracticeHistory();
  toast(item.saved ? 'Line saved — it comes back in spaced review' : 'Taken out of review');
}
// Microphone, recognition and scoring are shared with the library (scripts/speak.js).
const Speak = globalThis.OneClickSpeak;
const { NO_SPACES } = Speak;

// Opens the microphone for this practice run; false (and the setup tab) when it isn't allowed yet.
async function ensureMic() {
  if (api.fakeSpeech || practice.mic?.stream.active) return true;
  if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) {
    toast('This browser can’t record here — the speaking check is off', { error: true });
    return false;
  }
  if ((await Speak.micState()) !== 'granted') {
    toast('Allow the microphone once in the tab that opens');
    setTimeout(() => api.openMicSetup(), 700);
    return false;
  }
  try {
    practice.mic = await Speak.openMic();
    return true;
  } catch (error) {
    if (error?.name === 'NotAllowedError') setTimeout(() => api.openMicSetup(), 700);
    toast(error?.name === 'NotFoundError' ? 'No microphone found' : 'Couldn’t open the microphone', { error: true });
    return false;
  }
}

function releaseMic() {
  practice.mic?.close();
  practice.mic = null;
}

// How long the line takes to say at 1×. Captions have no end times, and the next line can start
// much later (music, pauses), so it's estimated from the text and capped by that gap.
function spokenLength(i) {
  const line = transcript.lines[i];
  const lang = transcript.tracks[transcript.track]?.lang || '';
  const perSecond = NO_SPACES.test(lang) ? 6 : 13; // characters
  return Math.max(0.8, Math.min(lineEnd(i) - line.start, line.text.length / perSecond + 0.6));
}

async function startShadowing(i) {
  const line = transcript.lines[i];
  if (!line) return;
  const prefs = shadowPrefs();
  const length = spokenLength(i);
  if (prefs.check && !(await ensureMic())) {
    if (!api.fakeSpeech && !practice.mic) return;
  }
  // With the check on, your turn is a little longer: time to start, and a margin for slower speech.
  const speakMs = prefs.check ? Math.round(length * 1000 * 1.4 + 1600) : undefined;
  const response = await command('shadowLine', { start: line.start, end: lineEnd(i), times: prefs.times, rate: prefs.rate, speakMs }, 'Couldn’t start shadowing');
  if (!response) {
    releaseMic();
    return;
  }
  abortAttempt();
  clearTimeout(practice.hideTimer);
  Object.assign(practice, {
    index: i, line, length, lang: transcript.tracks[transcript.track]?.lang || 'en',
    phase: 'listen', round: 1, times: prefs.times, best: null, tries: 0,
    lineId: `${video.id}-${Math.round(line.start * 10)}`, history: null
  });
  loadSpeech().then((speech) => {
    if (practice.index !== i) return;
    practice.history = speech.items.find((x) => x.id === practice.lineId) || null;
    renderPracticeHistory();
  });
  transcript.rows.forEach((row) => row?.classList.remove('shadowing'));
  transcript.rows[i]?.classList.add('shadowing');
  pauseFollow();
  el.shadowLine.textContent = line.text;
  el.shadowResult.hidden = true;
  el.shadowNote.hidden = true;
  el.shadowCheck.setAttribute('aria-pressed', String(prefs.check));
  el.shadowCard.hidden = false;
  renderPracticeHead();
}

function renderPracticeHead() {
  const { phase, round, times } = practice;
  el.shadowCard.dataset.phase = phase;
  const label = {
    listen: `Listen · ${round}/${times}`,
    speak: shadowPrefs().check ? 'Your turn — speak now' : 'Your turn — say it out loud',
    checking: 'Checking…',
    checked: round < times ? 'Listen again in a moment' : 'Last try',
    done: practice.best !== null ? `Done · best ${practice.best}%`
      : practice.tries ? `Done · ${practice.tries} ${practice.tries === 1 ? 'try' : 'tries'} recorded` : 'Done — nice work',
    stopped: 'Stopped'
  }[phase] || '';
  el.shadowPhase.textContent = label;
  el.shadowDots.replaceChildren(...Array.from({ length: times }, (_, n) => {
    const dot = document.createElement('i');
    const finished = phase === 'done' || n < round - 1 || (n === round - 1 && ['speak', 'checking', 'checked'].includes(phase));
    dot.className = finished ? 'done' : n === round - 1 ? 'cur' : '';
    return dot;
  }));
}

function onShadowPhase(message) {
  if (practice.index < 0 || el.shadowCard.hidden) return;
  if (message.round) practice.round = message.round;
  if (message.times) practice.times = message.times;
  practice.phase = message.phase;
  if (message.phase === 'speak') {
    renderPracticeHead();
    if (shadowPrefs().check) beginAttempt(message.ms || practice.length * 1000 + 900);
    return;
  }
  // Any other phase ends the try in progress first.
  const finished = finishAttempt();
  renderPracticeHead();
  if (message.phase === 'done' || message.phase === 'stopped') {
    finished.then(() => {
      renderPracticeHead();
      releaseMic();
      transcript.rows[practice.index]?.classList.remove('shadowing');
      const keep = message.phase === 'done' && practice.tries > 0;
      practice.hideTimer = setTimeout(closePractice, keep ? 20000 : message.phase === 'done' ? 2500 : 900);
    });
  }
}

function closePractice() {
  clearTimeout(practice.hideTimer);
  abortAttempt();
  releaseMic();
  transcript.rows[practice.index]?.classList.remove('shadowing');
  el.shadowCard.hidden = true;
  practice.index = -1;
}

// ---- One try: record, meter, recognise ----
function beginAttempt(ms) {
  abortAttempt();
  const attempt = { chunks: [], heard: '', asr: false, asrError: '', levels: [], started: performance.now(), done: null };
  practice.attempt = attempt;
  if (practice.mic?.ctx.state === 'suspended') practice.mic.ctx.resume().catch(() => {});
  el.shadowMeter.hidden = false;
  el.shadowResult.hidden = true;
  el.shadowLine.textContent = practice.line.text;
  if (practice.mic) {
    try {
      attempt.recorder = new MediaRecorder(practice.mic.stream);
      attempt.recorder.ondataavailable = (event) => { if (event.data.size) attempt.chunks.push(event.data); };
      attempt.stopped = new Promise((resolve) => { attempt.recorder.onstop = resolve; });
      attempt.recorder.start();
    } catch { attempt.recorder = null; }
  }
  if (Speak.canRecognise() && !api.fakeSpeech) startRecognition(attempt);
  // Level meter and voice timing, 20 times a second.
  const bars = [...el.shadowMeter.children];
  attempt.meter = setInterval(() => {
    let level = 0;
    if (practice.mic) {
      level = practice.mic.level();
    } else if (api.fakeSpeech) {
      const t = (performance.now() - attempt.started) / 1000;
      level = t > 0.4 && t < 0.4 + practice.length * 1.1 ? 0.05 + Math.random() * 0.08 : 0.003;
    }
    attempt.levels.push([performance.now() - attempt.started, level]);
    const height = Math.min(1, level / 0.12);
    bars.forEach((bar, n) => {
      const shape = 0.45 + 0.55 * Math.sin(((n + 1) / (bars.length + 1)) * Math.PI);
      bar.style.height = `${4 + Math.round(18 * height * shape * (0.7 + Math.random() * 0.3))}px`;
    });
  }, 50);
  // Finish a moment before the video plays again, so the recording doesn't hear it.
  attempt.timer = setTimeout(() => finishAttempt(), Math.max(800, ms - 200));
}

async function startRecognition(attempt) {
  const session = await Speak.recognise(practice.lang);
  if (practice.attempt !== attempt) {
    try { session.recognition?.abort(); } catch { /* not started */ }
    return;
  }
  Object.assign(attempt, { session, asr: session.on, ended: session.ended, recognition: session.recognition });
}

function abortAttempt() {
  const attempt = practice.attempt;
  if (!attempt) return;
  clearInterval(attempt.meter);
  clearTimeout(attempt.timer);
  try { attempt.recorder?.state === 'recording' && attempt.recorder.stop(); } catch { /* already stopped */ }
  try { attempt.recognition?.abort(); } catch { /* already stopped */ }
  practice.attempt = null;
  el.shadowMeter.hidden = true;
}

function finishAttempt() {
  const attempt = practice.attempt;
  if (!attempt) return Promise.resolve();
  if (attempt.done) return attempt.done;
  attempt.done = (async () => {
    clearInterval(attempt.meter);
    clearTimeout(attempt.timer);
    el.shadowMeter.hidden = true;
    if (practice.phase === 'speak') {
      practice.phase = 'checking';
      renderPracticeHead();
    }
    try { if (attempt.recorder?.state === 'recording') attempt.recorder.stop(); } catch { /* already stopped */ }
    try { attempt.recognition?.stop(); } catch { /* already stopped */ }
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    await Promise.race([Promise.all([attempt.stopped, attempt.ended].filter(Boolean)), wait(1500)]);
    if (practice.attempt !== attempt) return;
    practice.attempt = null;
    if (attempt.session) Object.assign(attempt, { heard: attempt.session.heard, asrError: attempt.session.error });
    if (attempt.chunks.length) {
      if (practice.lastUrl) URL.revokeObjectURL(practice.lastUrl);
      practice.lastUrl = URL.createObjectURL(new Blob(attempt.chunks, { type: attempt.recorder?.mimeType || 'audio/webm' }));
    }
    if (api.fakeSpeech) {
      // Preview: pretend most of the line was heard.
      const words = practice.line.text.split(/\s+/);
      attempt.heard = words.filter((_, n) => n % 5 !== 3).join(' ');
      attempt.asr = true;
    }
    showAttemptResult(attempt);
    if (practice.phase === 'checking') {
      practice.phase = 'checked';
      renderPracticeHead();
    }
  })();
  return attempt.done;
}

function showAttemptResult(attempt) {
  practice.tries += 1;
  const spoke = Speak.voicedSeconds(attempt.levels);
  const speaker = practice.length;
  const usedWords = Speak.wordsUsable({ on: attempt.asr, error: attempt.asrError });
  const result = usedWords ? Speak.score(practice.line.text, attempt.heard, practice.lang) : null;
  const score = result?.score ?? null;
  if (result) {
    el.shadowLine.replaceChildren(...Speak.markedParts(practice.line.text, practice.lang, result.hit));
    practice.best = Math.max(practice.best ?? 0, score);
  }
  if (!(spoke < 0.3 && !attempt.heard)) recordPractice(score);
  const silent = spoke < 0.3 && !attempt.heard;
  el.shadowScore.textContent = silent ? '—' : score !== null ? `${score}%` : `${spoke.toFixed(1)}s`;
  el.shadowScore.dataset.level = silent ? 'none' : Speak.level(score);
  el.shadowVerdict.textContent = silent
    ? 'Didn’t hear you — speak up, or check the microphone'
    : score === null ? 'Listen back and compare' : Speak.verdict(score);
  const pace = silent ? '' : Speak.pace(spoke, speaker);
  el.shadowPace.textContent = silent ? '' : `You ${spoke.toFixed(1)} s · speaker ${speaker.toFixed(1)} s at 1× · ${pace}`;
  el.shadowPlay.hidden = !practice.lastUrl;
  el.shadowResult.hidden = false;
  // Say once why there's no word check.
  if (!usedWords && !el.shadowNote.dataset.shown) {
    el.shadowNote.textContent = attempt.asrError === 'language-not-supported'
      ? 'Word check doesn’t support this language here — your pace and recording still work.'
      : 'This browser has no speech service for a word check (Brave doesn’t), so you get your pace and a recording to compare.';
    el.shadowNote.hidden = false;
    el.shadowNote.dataset.shown = '1';
  }
}

async function toggleSpeakingCheck() {
  const on = !shadowPrefs().check;
  setShadowPrefs({ check: on }, { quiet: true });
  el.shadowCheck.setAttribute('aria-pressed', String(on));
  if (!on) {
    abortAttempt();
    releaseMic();
    toast('Speaking check off');
    return;
  }
  if (!(await ensureMic())) {
    if (!api.fakeSpeech) {
      el.shadowCheck.setAttribute('aria-pressed', 'false');
      setShadowPrefs({ check: false }, { quiet: true });
      return;
    }
  }
  toast('Speaking check on — speak during your turn');
  // Start the line again with the longer turn.
  if (practice.index >= 0 && !['done', 'stopped'].includes(practice.phase)) startShadowing(practice.index);
}

// ---------------------------------------------------------------------------
// Study packs: one video's notes, clips and words in a file a friend can import
// ---------------------------------------------------------------------------
async function downloadStudyPack() {
  const vocab = (await api.getLocal('vocab'))?.items || [];
  const pack = {
    app: 'OneClickYT', kind: 'study-pack', version: api.version, exportedAt: new Date().toISOString(),
    video: { id: video.id, title: video.title, author: video.author },
    notes: notes.items, vocab: vocab.filter((v) => v.videoId === video.id)
  };
  if (!pack.notes.length && !pack.vocab.length) {
    toast('Add a note, clip or word first', { error: true });
    return;
  }
  downloadText(JSON.stringify(pack, null, 2), `${safeName(video.title)}.oneclickyt.json`, 'application/json');
  toast('Study pack saved — share the file; they open it in the library');
}

// Anki: this video's notes, clips and words as flashcards (scripts/anki.js).
async function downloadAnki() {
  const vocab = ((await api.getLocal('vocab'))?.items || []).filter((v) => v.videoId === video.id);
  // Same deck name and thumbnail choice as the library's Anki dialog (same extension origin).
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem('oneclickyt-anki') || '{}'); } catch { /* storage blocked */ }
  const deck = prefs.deck || 'OneClickYT';
  const { text, cards } = OneClickAnki.build({
    videos: [{ id: video.id, title: video.title, author: video.author, items: notes.items }], words: vocab,
    include: { notes: true, clips: true, words: true }, deck, thumbs: !!prefs.thumbs
  });
  if (!cards) {
    toast('Add a note, clip or word first', { error: true });
    return;
  }
  downloadText(text, `${safeName(video.title)} — Anki.txt`, 'text/plain;charset=utf-8');
  toast(`${cards} Anki card${cards === 1 ? '' : 's'} saved — in Anki, File → Import`);
}

// ---------------------------------------------------------------------------
// Picture filters
// ---------------------------------------------------------------------------
const sendFilters = throttle((change) => command('setFilters', change), 60);

function renderFilters(filters) {
  el.filterSliders.forEach((slider) => {
    const value = filters[slider.dataset.filter] ?? 1;
    slider.value = value;
    setFill(slider);
    const out = $(`[data-filter-out="${slider.dataset.filter}"]`);
    setText(out, `${Math.round(value * 100)}%`);
    out.classList.toggle('changed', Math.abs(value - 1) > 0.001);
  });
  setPressed(el.mirrorBtn, filters.mirror);
}

function bindFilters() {
  el.filterSliders.forEach((slider) => {
    setFill(slider);
    slider.addEventListener('input', () => {
      hold('filters');
      const key = slider.dataset.filter;
      const value = Number(slider.value);
      setFill(slider);
      const out = $(`[data-filter-out="${key}"]`);
      setText(out, `${Math.round(value * 100)}%`);
      out.classList.toggle('changed', Math.abs(value - 1) > 0.001);
      sendFilters({ [key]: value });
    });
    // Double-click a slider to put it back to 100%.
    slider.addEventListener('dblclick', () => {
      slider.value = 1;
      slider.dispatchEvent(new Event('input'));
    });
  });
  el.mirrorBtn.addEventListener('click', async () => {
    hold('filters');
    const next = el.mirrorBtn.getAttribute('aria-pressed') !== 'true';
    setPressed(el.mirrorBtn, next);
    if (await command('setFilters', { mirror: next })) toast(next ? 'Video mirrored' : 'Mirror off');
  });
  el.filtersReset.addEventListener('click', async () => {
    hold('filters');
    const response = await command('setFilters', { reset: true });
    if (response?.filters) {
      renderFilters(response.filters);
      toast('Picture reset');
    }
  });
}

// ---------------------------------------------------------------------------
// Smart tab: time saved + automations
// ---------------------------------------------------------------------------
function formatSaved(seconds) {
  const s = Math.round(seconds || 0);
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

async function refreshSaved() {
  const saved = (await api.getLocal('timeSaved')) || {};
  const total = saved.total || {};
  const isToday = saved.day === new Date().toLocaleDateString('en-CA');
  const today = isToday ? saved.today || {} : {};
  const sum = (o) => Object.values(o).reduce((a, b) => a + (b || 0), 0);
  setText(el.savedTotal, formatSaved(sum(total)));
  setText(el.savedToday, `Today ${formatSaved(sum(today))}`);
  el.savedParts.forEach((part) => setText(part, formatSaved(total[part.dataset.saved])));
}

function bindSmart(settings) {
  const renderSponsor = () => {
    setAttr(el.sbSwitch, 'aria-checked', String(!!settings.sponsorBlock));
    el.sbCats.classList.toggle('off', !settings.sponsorBlock);
    el.sbChips.forEach((chip) => setPressed(chip, settings.sbCategories.includes(chip.dataset.sb)));
  };
  renderSponsor();

  el.sbSwitch.addEventListener('click', async () => {
    if (settings.sponsorBlock) {
      settings.sponsorBlock = false;
      renderSponsor();
      api.setSetting('sponsorBlock', false);
      toast('Sponsor skipping off');
      return;
    }
    // Save first: if the permission prompt closes the popup, the choice is kept.
    settings.sponsorBlock = true;
    renderSponsor();
    await api.setSetting('sponsorBlock', true);
    let granted = false;
    try { granted = await api.requestSponsorPermission(); } catch { granted = false; }
    if (!granted) {
      settings.sponsorBlock = false;
      renderSponsor();
      api.setSetting('sponsorBlock', false);
      toast('SponsorBlock needs permission to load segments', { error: true });
      return;
    }
    api.send('reloadSegments').catch(() => {});
    toast('Skipping sponsors & filler');
  });

  el.sbChips.forEach((chip) => chip.addEventListener('click', () => {
    const key = chip.dataset.sb;
    const has = settings.sbCategories.includes(key);
    if (has && settings.sbCategories.length === 1) {
      toast('Keep at least one type', { error: true });
      return;
    }
    settings.sbCategories = has ? settings.sbCategories.filter((c) => c !== key) : [...settings.sbCategories, key];
    renderSponsor();
    api.setSetting('sbCategories', settings.sbCategories);
  }));

  setAttr(el.silenceSwitch, 'aria-checked', String(!!settings.silenceSkip));
  el.silenceSwitch.addEventListener('click', () => {
    settings.silenceSkip = !settings.silenceSkip;
    setAttr(el.silenceSwitch, 'aria-checked', String(settings.silenceSkip));
    silenceHintShown = false;
    api.setSetting('silenceSkip', settings.silenceSkip);
    toast(`Silence skipping ${settings.silenceSkip ? 'on' : 'off'}`);
  });

  el.chapterPrev.addEventListener('click', () => jumpChapter(-1));
  el.chapterNext.addEventListener('click', () => jumpChapter(1));
}

// ---------------------------------------------------------------------------
// Content filter: hide channels, words and videos everywhere on YouTube
// ---------------------------------------------------------------------------
const block = { settings: null, type: 'keyword', autoChannel: false, page: 0, peek: false, channel: null, byRule: {} };
const fold = (text) => (text || '').normalize('NFKC').toLowerCase().trim();
// The same channel can come with a handle (home, search) or only a name (sidebar).
const sameRule = (a, b) => a.type === b.type && (fold(a.value) === fold(b.value)
  || (a.type === 'channel' && !!fold(a.name) && fold(a.name) === fold(b.name)));

// Accepts a word or phrase, an @handle, or a pasted YouTube channel / video link.
function parseBlockInput(raw, type) {
  const text = raw.trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text) || /^(www\.|m\.)?youtu(\.be|be\.com)\//i.test(text)) {
    try {
      const url = new URL(/^https?:/i.test(text) ? text : `https://${text}`);
      if (!/(^|\.)youtube\.com$|^youtu\.be$/.test(url.hostname)) return null;
      const handle = url.pathname.match(/^\/(@[^/]+)/)?.[1];
      if (handle) {
        const name = decodeURIComponent(handle);
        return { type: 'channel', value: name.toLowerCase(), name };
      }
      const id = url.searchParams.get('v')
        || (url.hostname === 'youtu.be' ? url.pathname.slice(1, 12) : url.pathname.match(/^\/(?:shorts|live)\/([\w-]{11})/)?.[1]);
      if (id && /^[\w-]{11}$/.test(id)) return { type: 'video', value: id, name: `Video ${id}` };
    } catch { /* not a URL */ }
    return null;
  }
  if (type === 'highlight') return { type: 'highlight', value: text.startsWith('@') ? text.toLowerCase() : text.slice(0, 80), name: text };
  if (text.startsWith('@')) return { type: 'channel', value: text.toLowerCase(), name: text };
  if (type === 'channel') return { type: 'channel', value: text, name: text };
  return { type: 'keyword', value: text.slice(0, 80) };
}

function saveBlockRules(list) {
  block.settings.blockRules = list;
  api.setSetting('blockRules', list);
  renderBlock();
}

function addBlockRule(rule) {
  const rules = block.settings.blockRules;
  if (rules.some((r) => sameRule(r, rule))) {
    toast('Already hidden', { error: true });
    return false;
  }
  saveBlockRules([...rules, { id: crypto.randomUUID().slice(0, 8), at: Date.now(), ...rule }]);
  return true;
}

function removeBlockRule(id) {
  const rule = block.settings.blockRules.find((r) => r.id === id);
  saveBlockRules(block.settings.blockRules.filter((r) => r.id !== id));
  if (rule?.type === 'highlight') toast(`No longer highlighting ${rule.name || rule.value}`);
  else if (rule) toast(`Showing ${rule.type === 'keyword' ? `“${rule.value}”` : rule.name || rule.value} again`);
}

const channelBlocked = (channel) => block.settings.blockRules.some((r) => r.type === 'channel'
  && ((channel.handle && fold(r.value) === channel.handle) || (channel.name && fold(r.name || r.value) === fold(channel.name))));

function renderBlockLive(state) {
  block.page = state.hiddenHere || 0;
  block.marked = state.markedHere || 0;
  block.peek = !!state.peek;
  block.channel = state.hasVideo && state.channel?.name ? state.channel : null;
  if (el.blockSheet.matches(':popover-open')) renderBlockHeader();
}

function renderBlockHeader() {
  const { blockOn } = block.settings;
  setAttr(el.blockSwitch, 'aria-checked', String(!!blockOn));
  el.blockSheet.classList.toggle('off', !blockOn);
  const today = block.byRule.today || 0;
  const parts = [];
  if (!blockOn) parts.push('Paused — everything shows');
  else {
    parts.push(today ? `<b>${today}</b> hidden today` : 'Nothing hidden today');
    if (block.page) parts.push(`<b>${block.page}</b> on this page`);
    if (block.marked) parts.push(`<b>★ ${block.marked}</b> highlighted`);
    if (block.byRule.comments) parts.push(`<b>${block.byRule.comments}</b> comment${block.byRule.comments === 1 ? '' : 's'}`);
  }
  // Numbers only, built from our own state: safe to set as HTML.
  const html = parts.join(' · ');
  if (el.blockStats.innerHTML !== html) el.blockStats.innerHTML = html;
  setPressed(el.blockPeek, block.peek);
  el.blockPeek.disabled = !blockOn;
  const channel = block.channel;
  el.blockChannel.hidden = !channel || channelBlocked(channel);
  if (channel) setText(el.blockChannelText, `Hide channel · ${channel.name}`);
}

function renderBlock() {
  const rules = block.settings.blockRules;
  const count = rules.length;
  el.blockCount.hidden = count === 0;
  setText(el.blockCount, String(count));
  const groups = [
    ['highlight', '★ Highlighted'],
    ['channel', 'Channels'],
    ['keyword', 'Words & phrases'],
    ['video', 'Single videos']
  ];
  const fragment = document.createDocumentFragment();
  for (const [type, label] of groups) {
    const list = rules.filter((r) => r.type === type);
    if (!list.length) continue;
    const group = document.createElement('section');
    group.className = `block-group ${type}`;
    const h3 = document.createElement('h3');
    h3.textContent = `${label} · ${list.length}`;
    const chips = document.createElement('div');
    chips.className = 'block-chips';
    for (const rule of [...list].reverse()) {
      const chip = document.createElement('span');
      chip.className = 'block-chip';
      const text = document.createElement('span');
      text.textContent = rule.type === 'keyword' ? rule.value : rule.name || rule.value;
      if (rule.type === 'highlight') text.title = 'Highlighted, not hidden';
      text.title = rule.type === 'channel' && rule.value !== rule.name ? `${rule.name} (${rule.value})` : text.textContent;
      chip.append(text);
      const hits = block.byRule[rule.id];
      if (hits) {
        const em = document.createElement('em');
        em.textContent = String(hits);
        em.title = `Hidden ${hits} video${hits === 1 ? '' : 's'} so far`;
        chip.append(em);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.setAttribute('aria-label', `Stop hiding ${text.textContent}`);
      remove.innerHTML = '<svg><use href="#i-x"/></svg>';
      remove.addEventListener('click', () => removeBlockRule(rule.id));
      chip.append(remove);
      chips.append(chip);
    }
    group.append(h3, chips);
    fragment.append(group);
  }
  el.blockGroups.replaceChildren(fragment);
  el.blockEmpty.hidden = count > 0;
  el.blockGroups.hidden = count === 0;
  renderBlockHeader();
}

async function refreshBlockStats() {
  await api.send('flushFilterStats').catch(() => {});
  const stats = (await api.getLocal('blockStats')) || {};
  const isToday = stats.day === new Date().toLocaleDateString('en-CA');
  block.byRule = { ...(stats.byRule || {}), today: isToday ? stats.today || 0 : 0, comments: isToday ? stats.comments || 0 : 0 };
  renderBlock();
}

function setBlockType(type) {
  block.type = type;
  el.blockTypes.forEach((btn) => setPressed(btn, btn.dataset.blockType === type));
  el.blockInput.placeholder = type === 'channel' ? 'Channel name, @handle or channel link'
    : type === 'highlight' ? 'A word or @channel to highlight' : 'A word, @channel, or a YouTube link';
}

function bindBlock(settings) {
  block.settings = settings;
  el.blockButton.checked = settings.blockButton !== false;
  renderBlock();

  el.blockSheet.addEventListener('toggle', (event) => {
    if (event.newState !== 'open') return;
    refreshBlockStats();
    setTimeout(() => el.blockInput.focus(), 50);
  });
  el.blockSwitch.addEventListener('click', () => {
    settings.blockOn = !settings.blockOn;
    api.setSetting('blockOn', settings.blockOn);
    renderBlockHeader();
    toast(settings.blockOn ? 'Hiding is on' : 'Hiding paused — everything shows');
  });
  el.blockTypes.forEach((btn) => btn.addEventListener('click', () => {
    block.autoChannel = false;
    setBlockType(btn.dataset.blockType);
    el.blockInput.focus();
  }));
  el.blockInput.addEventListener('input', () => {
    el.blockAdd.disabled = !el.blockInput.value.trim();
    // Typing @ means a channel; deleting it goes back to a word.
    const at = el.blockInput.value.startsWith('@');
    if (at && block.type === 'keyword') {
      setBlockType('channel');
      block.autoChannel = true;
    } else if (!at && block.autoChannel) {
      setBlockType('keyword');
      block.autoChannel = false;
    }
  });
  el.blockForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const rule = parseBlockInput(el.blockInput.value, block.type);
    if (!rule) {
      toast('That link isn’t a YouTube channel or video', { error: true });
      return;
    }
    if (!addBlockRule(rule)) return;
    el.blockInput.value = '';
    el.blockAdd.disabled = true;
    if (block.autoChannel) {
      setBlockType('keyword');
      block.autoChannel = false;
    }
    toast(rule.type === 'highlight' ? `Highlighting ${rule.name}`
      : rule.type === 'keyword' ? `Hiding videos about “${rule.value}”`
        : rule.type === 'channel' ? `Hiding ${rule.name}` : 'Hiding that video');
  });
  el.blockChannel.addEventListener('click', () => {
    const channel = block.channel;
    if (!channel) return;
    if (addBlockRule({ type: 'channel', value: channel.handle || channel.name, name: channel.name })) {
      toast(`Hiding ${channel.name} everywhere else`);
    }
  });
  el.blockButton.addEventListener('change', () => {
    settings.blockButton = el.blockButton.checked;
    api.setSetting('blockButton', settings.blockButton);
  });

  // Suggestions by length and age, and comments.
  el.blockLength.value = String(settings.blockMinLength || 0);
  el.blockAge.value = String(settings.blockMaxAge || 0);
  el.blockComments.checked = settings.blockComments !== false;
  el.blockWatched.value = String(settings.hideWatched || 0);
  el.blockWatched.addEventListener('change', () => {
    settings.hideWatched = Number(el.blockWatched.value);
    api.setSetting('hideWatched', settings.hideWatched);
    toast(settings.hideWatched === 90 ? 'Hiding videos you’ve watched'
      : settings.hideWatched === 50 ? 'Hiding videos you’ve watched half of or more' : 'Showing watched videos');
  });
  el.blockLength.addEventListener('change', () => {
    settings.blockMinLength = Number(el.blockLength.value);
    api.setSetting('blockMinLength', settings.blockMinLength);
    toast(settings.blockMinLength ? `Hiding suggestions under ${el.blockLength.selectedOptions[0].text}` : 'Showing suggestions of any length');
  });
  el.blockAge.addEventListener('change', () => {
    settings.blockMaxAge = Number(el.blockAge.value);
    api.setSetting('blockMaxAge', settings.blockMaxAge);
    toast(settings.blockMaxAge ? `Hiding suggestions older than ${el.blockAge.selectedOptions[0].text}` : 'Showing suggestions of any age');
  });
  el.blockComments.addEventListener('change', () => {
    settings.blockComments = el.blockComments.checked;
    api.setSetting('blockComments', settings.blockComments);
  });
  el.blockPeek.addEventListener('click', async () => {
    const next = !block.peek;
    const response = await command('setPeek', { value: next }, 'Open a YouTube page to peek');
    if (!response) return;
    block.peek = response.peek;
    setPressed(el.blockPeek, block.peek);
    toast(block.peek ? 'Hidden videos are outlined on the page' : 'Peek off');
  });
}

// ---------------------------------------------------------------------------
// Focus schedule (logic shared with the content script in schedule.js)
// ---------------------------------------------------------------------------
const PRESETS = {
  work: { days: [1, 2, 3, 4, 5], from: '09:00', to: '17:00' },
  study: { days: [1, 2, 3, 4, 5], from: '08:00', to: '15:00' },
  evening: { days: [0, 1, 2, 3, 4, 5, 6], from: '18:00', to: '23:00' }
};

function describeChange(date) {
  if (!date) return '';
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay ? time : `${date.toLocaleDateString([], { weekday: 'short' })} ${time}`;
}

function renderSchedule(settings) {
  const schedule = settings.focusSchedule;
  const { isActive, nextChange } = globalThis.OneClickSchedule;
  const active = isActive(schedule);
  setAttr(el.scheduleSwitch, 'aria-checked', String(!!schedule.on));
  el.scheduleSheet.classList.toggle('off', !schedule.on);
  setPressed(el.scheduleOpen, schedule.on);
  el.scheduleDays.forEach((chip) => setPressed(chip, schedule.days.includes(Number(chip.dataset.day))));
  el.schedulePresets.forEach((chip) => {
    const preset = PRESETS[chip.dataset.preset];
    setPressed(chip, schedule.on && preset.from === schedule.from && preset.to === schedule.to
      && preset.days.length === schedule.days.length && preset.days.every((d) => schedule.days.includes(d)));
  });
  if (el.scheduleFrom.value !== schedule.from) el.scheduleFrom.value = schedule.from;
  if (el.scheduleTo.value !== schedule.to) el.scheduleTo.value = schedule.to;

  const change = describeChange(nextChange(schedule));
  let html = 'Off — focus mode applies all the time.';
  if (schedule.on && !schedule.days.length) html = 'Pick at least one day.';
  else if (schedule.on) html = active ? `<b>On now</b>${change ? ` · until ${change}` : ''}` : `<b>Paused now</b>${change ? ` · starts ${change}` : ''}`;
  // Built only from our own labels and times.
  if (el.scheduleStatus.innerHTML !== html) el.scheduleStatus.innerHTML = html;
  el.focusChipsGroup.classList.toggle('scheduled-off', !active);
  el.focusChipsGroup.title = active ? '' : `Focus mode is paused until ${change}`;
  el.scheduleOpen.title = schedule.on
    ? `Focus schedule: ${schedule.from}–${schedule.to} (${active ? 'on now' : 'paused now'})`
    : 'Focus only during certain hours';
}

function bindSchedule(settings) {
  settings.focusSchedule = { ...PRESETS.work, on: false, ...settings.focusSchedule };
  const save = () => {
    api.setSetting('focusSchedule', settings.focusSchedule);
    renderSchedule(settings);
  };
  el.scheduleSwitch.addEventListener('click', () => {
    settings.focusSchedule = { ...settings.focusSchedule, on: !settings.focusSchedule.on };
    save();
    toast(settings.focusSchedule.on ? 'Focus mode now follows your schedule' : 'Focus mode applies all the time');
  });
  el.schedulePresets.forEach((chip) => chip.addEventListener('click', () => {
    settings.focusSchedule = { ...PRESETS[chip.dataset.preset], on: true };
    save();
    toast(`Focus schedule: ${chip.title}`);
  }));
  el.scheduleDays.forEach((chip) => chip.addEventListener('click', () => {
    const day = Number(chip.dataset.day);
    const days = settings.focusSchedule.days.includes(day)
      ? settings.focusSchedule.days.filter((d) => d !== day)
      : [...settings.focusSchedule.days, day];
    settings.focusSchedule = { ...settings.focusSchedule, days, on: true };
    save();
  }));
  [el.scheduleFrom, el.scheduleTo].forEach((input) => input.addEventListener('change', () => {
    if (!input.value) return;
    settings.focusSchedule = { ...settings.focusSchedule, [input === el.scheduleFrom ? 'from' : 'to']: input.value, on: true };
    save();
  }));
  el.scheduleSheet.addEventListener('toggle', (event) => { if (event.newState === 'open') renderSchedule(settings); });
  renderSchedule(settings);
  setInterval(() => renderSchedule(settings), 30000);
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
  if (name === 'smart') refreshSaved();
  if (name === 'chapters') {
    if (contentsMode === 'transcript' && transcript.status === 'idle' && video.id) loadTranscript();
    if (contentsMode === 'transcript') requestAnimationFrame(() => scrollToLine(transcript.index, 'auto'));
    else scrollCurrentChapter();
    if (!el.contentsNew.hidden) {
      el.contentsNew.hidden = true;
      try { localStorage.setItem('oneclickyt-seen-transcript', '1'); } catch { /* storage blocked */ }
    }
  }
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
  try { el.contentsNew.hidden = localStorage.getItem('oneclickyt-seen-transcript') === '1'; } catch { el.contentsNew.hidden = true; }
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
  el.clipSave.disabled = a === null || b === null;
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
// Key points: Chrome's built-in AI summarises the transcript on this computer
// (scripts/keypoints.js). Each point links to its moment and can be saved as a note.
// ---------------------------------------------------------------------------
const KP = globalThis.OneClickKeyPoints;
const kp = { key: '', sections: null, abort: null, cache: null, mode: 'points', sub: {}, can: { points: false, quiz: false } };
const KP_CACHE = 'keypoints'; // { "<videoId>|<lang>": { at, title, sections } }, the last 30 videos
const kpKey = () => `${video.id}|${transcript.tracks[transcript.track]?.lang || ''}|${transcript.tracks[transcript.track]?.kind || ''}`;

// The preview has no model: a stand-in that "downloads" once, then picks a few sentences.
const previewSummarizer = (() => {
  let downloaded = false;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  return {
    availability: async () => (downloaded ? 'available' : 'downloadable'),
    async create({ monitor }) {
      const target = new EventTarget();
      monitor?.(target);
      if (!downloaded) {
        for (const loaded of [0, 0.35, 0.7, 1]) {
          await wait(250);
          target.dispatchEvent(Object.assign(new Event('downloadprogress'), { loaded }));
        }
        downloaded = true;
      }
      return {
        async summarize(text) {
          await wait(350);
          const sentences = text.split(/(?<=[.!?])\s+/).filter((x) => x.length > 30);
          return sentences.filter((_, i) => i % Math.max(1, Math.floor(sentences.length / 3)) === 0).slice(0, 3)
            .map((x) => `- ${x.slice(0, 120)}`).join('\n') || '- A short part without much to say.';
        },
        destroy() {}
      };
    }
  };
})();

// Show the button only where Chrome can run a model at all; each tab only where its model can.
async function initKeypoints() {
  const Summarizer = api.summarizer();
  let state = 'unavailable';
  try { state = Summarizer?.availability ? await Summarizer.availability(KP.OPTIONS) : 'unavailable'; } catch { /* old API */ }
  kp.can.points = state !== 'unavailable';
  kp.can.quiz = !!(await QZ.languages(api.languageModel(), 'en'));
  el.kpTabPoints.hidden = !kp.can.points;
  el.kpTabQuiz.hidden = !kp.can.quiz;
  el.kpToggle.hidden = !kp.can.points && !kp.can.quiz;
  if (!kp.can.points) kp.mode = 'quiz';
}

// The line under the tabs belongs to whichever tab is showing.
function setSub(mode, text) {
  kp.sub[mode] = text;
  if (kp.mode === mode) setText(el.kpSub, text);
}

function setCardMode(mode) {
  kp.mode = mode;
  el.kpPoints.hidden = mode !== 'points';
  el.kpQuiz.hidden = mode !== 'quiz';
  setPressed(el.kpTabPoints, mode === 'points');
  setPressed(el.kpTabQuiz, mode === 'quiz');
  setText(el.kpSub, kp.sub[mode] || 'Made on this computer · nothing is sent');
}

function showCard(mode) {
  if (reading.on) setReading(false);
  el.kpCard.hidden = false;
  setPressed(el.kpToggle, true);
  setCardMode(mode);
}

function kpMessage(...parts) {
  const box = document.createElement('div');
  box.className = 'kp-msg';
  box.append(...parts);
  el.kpBody.replaceChildren(box);
  el.kpFoot.hidden = true;
  return box;
}

function renderKeypointSection(section) {
  const wrap = document.createElement('section');
  wrap.className = 'kp-section';
  const head = document.createElement('h3');
  const at = document.createElement('button');
  at.type = 'button';
  at.textContent = formatTime(section.from);
  at.title = 'Jump here';
  at.addEventListener('click', () => seekTo(section.from));
  head.append(at, section.title ? `${section.title}${section.part ? ` (${section.part})` : ''}` : `From ${formatTime(section.from)}`);
  const list = document.createElement('ul');
  for (const point of section.points) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kp-point';
    btn.title = `Jump to ${formatTime(point.t)}`;
    const when = document.createElement('em');
    when.textContent = formatTime(point.t);
    btn.append(point.text, when);
    btn.addEventListener('click', () => seekTo(point.t));
    li.append(btn);
    list.append(li);
  }
  if (!section.points.length) {
    const li = document.createElement('li');
    li.className = 'kp-point';
    li.textContent = 'Nothing stood out here.';
    list.append(li);
  }
  wrap.append(head, list);
  return wrap;
}

function renderKeypoints(sections) {
  el.kpBody.replaceChildren(...sections.map(renderKeypointSection));
  const count = sections.reduce((n, section) => n + section.points.length, 0);
  el.kpFoot.hidden = count === 0;
  setSub('points', `${count} point${count === 1 ? '' : 's'} · made on this computer, nothing is sent`);
}

async function loadKeypointCache() {
  kp.cache ??= (await api.getLocal(KP_CACHE)) || {};
  return kp.cache;
}
async function saveKeypointCache(key, sections) {
  const cache = await loadKeypointCache();
  cache[key] = { at: Date.now(), title: video.title, sections };
  const keep = Object.entries(cache).sort((a, b) => b[1].at - a[1].at).slice(0, 30);
  kp.cache = Object.fromEntries(keep);
  await api.setLocal(KP_CACHE, kp.cache);
}

async function openKeypoints({ fresh = false } = {}) {
  if (transcript.status !== 'ready') return;
  if (!kp.can.points) return openQuiz();
  showCard('points');
  const key = kpKey();
  if (!fresh && kp.key === key && kp.sections) return renderKeypoints(kp.sections);
  if (!fresh && kp.abort && kp.key === key) return; // already working on it
  const cached = !fresh && (await loadKeypointCache())[key];
  if (cached) {
    Object.assign(kp, { key, sections: cached.sections });
    return renderKeypoints(cached.sections);
  }
  const Summarizer = api.summarizer();
  const lang = transcript.tracks[transcript.track]?.lang || 'en';
  const langs = await KP.languages(Summarizer, lang);
  if (!langs) {
    const name = transcript.tracks[transcript.track]?.name || lang;
    kpMessage(`Chrome’s built-in model can’t read ${name} yet. If the video has English captions, switch the transcript to English and try again.`);
    return;
  }
  if (langs.state === 'downloadable' || langs.state === 'downloading') {
    const intro = document.createElement('p');
    intro.append('Chrome makes key points with its own AI model, ', Object.assign(document.createElement('b'), { textContent: 'on this computer' }),
      ' — the transcript never leaves it. Chrome downloads the model once (a few GB) and keeps it for every site and extension.');
    const start = document.createElement('button');
    start.type = 'button';
    start.className = 'tool-btn';
    start.innerHTML = '<svg><use href="#i-download"/></svg>';
    start.append(langs.state === 'downloading' ? 'Continue' : 'Download the model and start');
    start.addEventListener('click', () => runKeypoints(key));
    kpMessage(intro, start);
    return;
  }
  runKeypoints(key);
}

async function runKeypoints(key) {
  kp.abort?.abort();
  const abort = new AbortController();
  Object.assign(kp, { key, sections: null, abort });
  const working = document.createElement('div');
  working.className = 'kp-working';
  const label = document.createElement('span');
  label.textContent = 'Starting Chrome’s model…';
  const bar = document.createElement('div');
  bar.className = 'kp-progress';
  const fill = document.createElement('i');
  bar.append(fill);
  working.append(label, bar);
  el.kpBody.replaceChildren(working);
  el.kpFoot.hidden = true;
  setSub('points', 'Made on this computer · nothing is sent');
  const done = [];
  try {
    const sections = await KP.run({
      Summarizer: api.summarizer(),
      lines: transcript.lines,
      chapters: chapters.videoId === video.id ? chapters.list : [],
      title: video.title,
      lang: transcript.tracks[transcript.track]?.lang || 'en',
      signal: abort.signal,
      onDownload: (loaded) => {
        label.textContent = `Downloading the model… ${Math.round(loaded * 100)}%`;
        fill.style.width = `${Math.round(loaded * 100)}%`;
      },
      onSection: ({ index, total, section }) => {
        if (kp.abort !== abort) return;
        done.push(section);
        label.textContent = index + 1 < total ? `Reading part ${index + 2} of ${total}…` : 'Done';
        fill.style.width = `${Math.round(((index + 1) / total) * 100)}%`;
        working.before(renderKeypointSection(section));
        if (index + 1 === total) working.remove();
      }
    });
    if (kp.abort !== abort) return;
    kp.sections = sections;
    renderKeypoints(sections);
    saveKeypointCache(key, sections);
  } catch (error) {
    if (kp.abort !== abort || error?.name === 'AbortError') return;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'tool-btn';
    retry.textContent = 'Try again';
    retry.addEventListener('click', () => runKeypoints(key));
    kpMessage(error?.code === 'unavailable' ? 'Chrome’s built-in model isn’t available here.'
      : error?.name === 'NotAllowedError' ? 'Chrome needs a click to start the model — press Try again.'
        : `Couldn’t make key points (${error?.name || 'error'}). ${done.length ? 'The parts so far are gone too; ' : ''}Try again in a moment.`, retry);
  } finally {
    if (kp.abort === abort) kp.abort = null;
  }
}

function closeKeypoints() {
  if (el.kpCard.hidden) return;
  kp.abort?.abort();
  kp.abort = null;
  if (quiz.generating) {
    // Stopped half-way: what was written stays, the rest can be written next time.
    quiz.abort?.abort();
    quiz.abort = null;
    quiz.generating = false;
    if (!quiz.questions.length) quiz.key = '';
    else quiz.total = quiz.questions.length;
  }
  el.kpCard.hidden = true;
  setPressed(el.kpToggle, false);
}

const openCard = (mode = kp.mode) => (mode === 'quiz' && kp.can.quiz ? openQuiz() : openKeypoints());

function keypointsMarkdown() {
  const lines = [`## Key points — ${video.title}`, ''];
  for (const section of kp.sections || []) {
    if (section.title) lines.push(`### ${section.title}`, '');
    for (const point of section.points) lines.push(`- [${formatTime(point.t)}](https://youtu.be/${video.id}?t=${Math.floor(point.t)}) ${point.text}`);
    lines.push('');
  }
  return lines.join('\n');
}

function saveKeypointNotes() {
  if (!video.id || !kp.sections) return;
  const have = new Set(notes.items.map((n) => n.text));
  let added = 0;
  for (const section of kp.sections) {
    for (const point of section.points) {
      const text = `Key point · ${point.text}`;
      if (have.has(text)) continue;
      notes.items.push({ id: crypto.randomUUID(), t: Math.floor(point.t), text });
      have.add(text);
      added += 1;
    }
  }
  if (added) {
    saveNotes();
    renderNotes();
  }
  toast(added ? `${added} key point${added === 1 ? '' : 's'} added to your notes` : 'They’re already in your notes');
}

function bindKeypoints() {
  initKeypoints();
  el.kpToggle.addEventListener('click', () => (el.kpCard.hidden ? openCard() : closeKeypoints()));
  el.kpTabPoints.addEventListener('click', () => openKeypoints());
  el.kpTabQuiz.addEventListener('click', () => openQuiz());
  el.kpClose.addEventListener('click', closeKeypoints);
  el.kpRedo.addEventListener('click', () => openKeypoints({ fresh: true }));
  el.kpSave.addEventListener('click', saveKeypointNotes);
  el.kpCopy.addEventListener('click', () => copyText(keypointsMarkdown(), 'Key points copied as Markdown'));
  el.kpCard.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeKeypoints();
      return;
    }
    if (kp.mode === 'quiz' && quizKey(event)) {
      event.preventDefault();
      event.stopPropagation();
    }
  });
}

// ---------------------------------------------------------------------------
// Quiz: Chrome's built-in model writes multiple-choice questions about the video on this
// computer (scripts/quiz.js). One at a time; a wrong answer can jump to the moment that explains it.
// ---------------------------------------------------------------------------
const QZ = globalThis.OneClickQuiz;
const QUIZ_CACHE = 'quizzes'; // { "<videoId>|<lang>|<kind>": { at, title, questions } }, the last 30 videos
const QUIZ_SIZE = 5;
const quiz = { key: '', questions: [], answers: [], index: 0, total: QUIZ_SIZE, generating: false, abort: null, cache: null, failed: '', progress: '', loaded: 1 };

// The preview has no model: a stand-in that writes "which of these does it say" questions.
const previewLanguageModel = (() => {
  let downloaded = false;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fillers = ['Nothing — this part is only music.', 'That the video is sponsored.', 'That the topic is too hard to explain.', 'A recipe for bread.'];
  const session = {
    async prompt(text) {
      await wait(450);
      const part = (text.match(/"{3}([\s\S]*)"{3}/) || [])[1] || '';
      const sentences = part.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.length > 25).map((x) => x.slice(0, 90));
      const said = sentences[Math.floor(sentences.length / 2)] || 'Something about the topic.';
      const choices = [said, ...fillers.slice(0, 3)];
      return JSON.stringify({ question: 'Which of these does the video say in this part?', choices, answer: 0, why: `The speaker says: “${said}”` });
    },
    clone: async () => session,
    destroy() {}
  };
  return {
    availability: async () => (downloaded ? 'available' : 'downloadable'),
    async create({ monitor }) {
      const target = new EventTarget();
      monitor?.(target);
      if (!downloaded) {
        for (const loaded of [0, 0.4, 0.8, 1]) {
          await wait(250);
          target.dispatchEvent(Object.assign(new Event('downloadprogress'), { loaded }));
        }
        downloaded = true;
      }
      return session;
    }
  };
})();

function quizMessage(...parts) {
  const box = document.createElement('div');
  box.className = 'kp-msg';
  box.append(...parts);
  el.quizBody.replaceChildren(box);
  return box;
}

async function loadQuizCache() {
  quiz.cache ??= (await api.getLocal(QUIZ_CACHE)) || {};
  return quiz.cache;
}
async function saveQuizCache(key, questions) {
  const cache = await loadQuizCache();
  cache[key] = { at: Date.now(), title: video.title, questions };
  quiz.cache = Object.fromEntries(Object.entries(cache).sort((a, b) => b[1].at - a[1].at).slice(0, 30));
  await api.setLocal(QUIZ_CACHE, quiz.cache);
}

// A new try at the same questions, with the choices in a new order.
function startAttempt(key, questions) {
  quiz.abort?.abort();
  Object.assign(quiz, {
    key, questions: questions.map((q) => QZ.shuffle(q)), answers: [], index: 0,
    total: questions.length, generating: false, abort: null, failed: ''
  });
  renderQuiz({ focus: true });
}

async function openQuiz({ fresh = false } = {}) {
  if (transcript.status !== 'ready' || !kp.can.quiz) return;
  showCard('quiz');
  const key = kpKey();
  if (!fresh && quiz.key === key && (quiz.questions.length || quiz.generating)) return renderQuiz({ focus: true });
  const cached = !fresh && (await loadQuizCache())[key];
  if (cached?.questions?.length) return startAttempt(key, cached.questions);
  const lang = transcript.tracks[transcript.track]?.lang || 'en';
  const langs = await QZ.languages(api.languageModel(), lang);
  if (!langs) {
    const name = transcript.tracks[transcript.track]?.name || lang;
    quizMessage(`Chrome’s built-in model can’t read ${name} yet. If the video has English captions, switch the transcript to English and try again.`);
    return;
  }
  if (langs.state === 'downloadable' || langs.state === 'downloading') {
    const intro = document.createElement('p');
    intro.append('Five questions about this video, written by Chrome’s own AI model ', Object.assign(document.createElement('b'), { textContent: 'on this computer' }),
      ' — the transcript never leaves it. Chrome downloads the model once (a few GB) and keeps it for every site and extension.');
    const start = quizButton(langs.state === 'downloading' ? 'Continue' : 'Download the model and start', () => runQuiz(key), { icon: 'i-download', cls: 'tool-btn' });
    quizMessage(intro, start);
    return;
  }
  runQuiz(key);
}

async function runQuiz(key) {
  quiz.abort?.abort();
  const abort = new AbortController();
  Object.assign(quiz, { key, questions: [], answers: [], index: 0, total: QUIZ_SIZE, generating: true, abort, failed: '', progress: 'Starting Chrome’s model…', loaded: 1 });
  renderQuiz();
  setSub('quiz', 'Written on this computer · nothing is sent');
  try {
    const questions = await QZ.run({
      LanguageModel: api.languageModel(),
      lines: transcript.lines,
      chapters: chapters.videoId === video.id ? chapters.list : [],
      title: video.title,
      lang: transcript.tracks[transcript.track]?.lang || 'en',
      count: QUIZ_SIZE,
      signal: abort.signal,
      onDownload: (loaded) => {
        if (quiz.abort !== abort) return;
        quiz.progress = loaded < 1 ? `Downloading the model… ${Math.round(loaded * 100)}%` : 'Writing the first question…';
        quiz.loaded = loaded;
        if (!quiz.questions.length) renderQuiz();
      },
      onQuestion: ({ total, question }) => {
        if (quiz.abort !== abort) return;
        quiz.total = total;
        quiz.questions.push(question);
        quiz.progress = 'Writing the next question…';
        // Waiting on this one: show it. Otherwise only the dots change.
        if (quiz.index === quiz.questions.length - 1 && quiz.answers[quiz.index] === undefined) renderQuiz({ focus: true });
        else renderQuizDots();
      }
    });
    if (quiz.abort !== abort) return;
    quiz.generating = false;
    quiz.total = questions.length;
    if (!questions.length) quiz.failed = 'The model couldn’t write sound questions for this video. Try again, or try key points instead.';
    else saveQuizCache(key, questions);
    finishGenerating();
  } catch (error) {
    if (quiz.abort !== abort || error?.name === 'AbortError') return;
    quiz.generating = false;
    quiz.total = quiz.questions.length;
    quiz.failed = error?.code === 'unavailable' ? 'Chrome’s built-in model isn’t available here.'
      : error?.name === 'NotAllowedError' ? 'Chrome needs a click to start the model — press Try again.'
        : `Couldn’t write more questions (${error?.name || 'error'}). Try again in a moment.`;
    finishGenerating();
  } finally {
    if (quiz.abort === abort) quiz.abort = null;
  }
}

// Writing has stopped: redraw what's on screen if it was waiting, or just the dots and the Next label.
function finishGenerating() {
  const waiting = quiz.index >= quiz.questions.length;
  const answered = quiz.answers[quiz.index] !== undefined;
  if (waiting || answered) renderQuiz({ focus: waiting });
  else renderQuizDots();
}

function renderQuizDots() {
  const dots = el.quizBody.querySelector('.quiz-dots');
  if (!dots) return;
  const total = Math.max(quiz.total, quiz.questions.length);
  dots.replaceChildren(...Array.from({ length: total }, (_, i) => {
    const dot = document.createElement('i');
    const answer = quiz.answers[i];
    dot.dataset.state = answer !== undefined ? (answer === quiz.questions[i].answer ? 'right' : 'wrong')
      : i === quiz.index ? 'now' : i >= quiz.questions.length ? 'wait' : '';
    return dot;
  }));
  const count = el.quizBody.querySelector('.quiz-count');
  if (count) count.textContent = `Question ${quiz.index + 1} of ${total}`;
}

function quizButton(label, run, { icon, cls = 'tool-btn small' } = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = cls;
  if (icon) button.innerHTML = `<svg><use href="#${icon}"/></svg>`;
  button.append(label);
  button.addEventListener('click', run);
  return button;
}

function renderQuiz({ focus = false } = {}) {
  const q = quiz.questions[quiz.index];
  if (q) return renderQuestion(q, focus);
  if (quiz.generating) {
    const working = document.createElement('div');
    working.className = 'kp-working';
    const label = document.createElement('span');
    label.textContent = quiz.progress || 'Writing questions…';
    const bar = document.createElement('div');
    bar.className = 'kp-progress';
    const fill = document.createElement('i');
    fill.style.width = `${Math.round((quiz.loaded < 1 ? quiz.loaded : quiz.questions.length / Math.max(1, quiz.total)) * 100)}%`;
    bar.append(fill);
    working.append(label, bar);
    el.quizBody.replaceChildren(working);
    return;
  }
  if (!quiz.questions.length) {
    quizMessage(quiz.failed || 'No questions yet.', quizButton('Try again', () => runQuiz(kpKey()), { cls: 'tool-btn' }));
    return;
  }
  renderQuizScore(focus);
}

function renderQuestion(q, focus) {
  const answered = quiz.answers[quiz.index];
  const top = document.createElement('div');
  top.className = 'quiz-top';
  const count = document.createElement('span');
  count.className = 'quiz-count';
  if (q.chapter) count.title = q.chapter;
  const dots = document.createElement('span');
  dots.className = 'quiz-dots';
  dots.setAttribute('aria-hidden', 'true');
  top.append(count, dots);

  const text = document.createElement('p');
  text.className = 'quiz-q';
  text.id = 'quiz-q';
  text.textContent = q.question;

  const list = document.createElement('ul');
  list.className = 'quiz-choices';
  list.setAttribute('aria-labelledby', 'quiz-q');
  q.choices.forEach((choice, i) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quiz-choice';
    const key = document.createElement('kbd');
    key.textContent = String(i + 1);
    const label = document.createElement('span');
    label.textContent = choice;
    button.append(key, label);
    if (answered !== undefined) {
      button.disabled = true;
      button.dataset.state = i === q.answer ? 'right' : i === answered ? 'wrong' : 'dim';
    }
    button.addEventListener('click', () => answerQuiz(i));
    li.append(button);
    list.append(li);
  });

  const parts = [top, text, list];
  if (answered !== undefined) {
    const right = answered === q.answer;
    const why = document.createElement('div');
    why.className = 'quiz-why';
    why.dataset.tone = right ? 'right' : 'wrong';
    why.setAttribute('role', 'status');
    const head = document.createElement('b');
    head.textContent = right ? 'Right.' : `Not quite — it’s ${q.answer + 1}.`;
    why.append(head, q.why || '');
    const actions = document.createElement('div');
    actions.className = 'quiz-actions';
    actions.append(quizButton(`Watch ${formatTime(q.t)}`, () => seekTo(q.t), { icon: 'i-play' }));
    const last = quiz.index + 1 >= quiz.questions.length && !quiz.generating;
    const next = quizButton(last ? 'See my score' : 'Next', nextQuestion, { cls: 'tool-btn small primary' });
    next.dataset.next = '';
    actions.append(next);
    parts.push(why, actions);
  }
  el.quizBody.replaceChildren(...parts);
  renderQuizDots();
  setSub('quiz', answered !== undefined ? 'Enter for the next · on this computer' : 'Keys 1–4 answer · on this computer');
  if (focus) el.quizBody.querySelector(answered !== undefined ? '[data-next]' : '.quiz-choice')?.focus({ focusVisible: false });
}

function answerQuiz(choice) {
  const q = quiz.questions[quiz.index];
  if (!q || quiz.answers[quiz.index] !== undefined) return;
  quiz.answers[quiz.index] = choice;
  renderQuestion(q, true);
}

function nextQuestion() {
  if (quiz.answers[quiz.index] === undefined) return;
  quiz.index += 1;
  renderQuiz({ focus: true });
}

function renderQuizScore(focus) {
  const asked = quiz.questions.filter((_, i) => quiz.answers[i] !== undefined).length;
  const right = quiz.questions.filter((q, i) => quiz.answers[i] === q.answer).length;
  const missed = quiz.questions.filter((q, i) => quiz.answers[i] !== undefined && quiz.answers[i] !== q.answer);
  const score = document.createElement('div');
  score.className = 'quiz-score';
  const big = document.createElement('b');
  big.textContent = `${right}/${asked}`;
  const words = document.createElement('span');
  words.textContent = !missed.length ? 'All right — you’ve got this video.'
    : right >= asked / 2 ? 'Good. Each miss below jumps to the part that explains it.'
      : 'Worth another look. Each miss below jumps to the part that explains it.';
  score.append(big, words);
  const parts = [score];
  if (missed.length) {
    const list = document.createElement('ul');
    list.className = 'quiz-missed';
    for (const q of missed) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kp-point';
      btn.title = `Jump to ${formatTime(q.t)}`;
      const body = document.createElement('span');
      const answer = document.createElement('b');
      answer.textContent = q.choices[q.answer];
      body.append(`${q.question} `, answer);
      const when = document.createElement('em');
      when.textContent = formatTime(q.t);
      btn.append(body, when);
      btn.addEventListener('click', () => seekTo(q.t));
      li.append(btn);
      list.append(li);
    }
    parts.push(list);
  }
  if (quiz.failed) {
    const note = document.createElement('p');
    note.className = 'kp-msg';
    note.textContent = `Only ${quiz.questions.length} this time. ${quiz.failed}`;
    parts.push(note);
  }
  const actions = document.createElement('div');
  actions.className = 'quiz-actions';
  if (missed.length) {
    const save = quizButton('Save misses', () => saveQuizNotes(missed), { icon: 'i-note' });
    save.title = 'Add each miss to your notes at its moment, so spaced review brings it back';
    actions.append(save);
  }
  actions.append(
    quizButton('Retry', () => startAttempt(quiz.key, quiz.questions), { cls: 'link-btn' }),
    quizButton('New quiz', () => runQuiz(kpKey()), { cls: 'tool-btn small primary' })
  );
  parts.push(actions);
  el.quizBody.replaceChildren(...parts);
  setSub('quiz', `${right} of ${asked} right · written on this computer`);
  if (focus) actions.querySelector('.primary')?.focus({ focusVisible: false });
}

// Misses become notes at their moment, so spaced review brings them back.
function saveQuizNotes(missed) {
  if (!video.id) return;
  const have = new Set(notes.items.map((n) => n.text));
  let added = 0;
  for (const q of missed) {
    const text = `Quiz · ${q.question} — ${q.choices[q.answer]}`;
    if (have.has(text)) continue;
    notes.items.push({ id: crypto.randomUUID(), t: Math.floor(q.t), text });
    have.add(text);
    added += 1;
  }
  if (added) {
    saveNotes();
    renderNotes();
  }
  toast(added ? `${added} note${added === 1 ? '' : 's'} added — they’ll come back in review` : 'They’re already in your notes');
}

// 1–4 answer, Enter goes on. True when the key was used.
function quizKey(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.target.matches?.('input, textarea')) return false;
  const q = quiz.questions[quiz.index];
  if (!q) return false;
  if (/^[1-4]$/.test(event.key) && quiz.answers[quiz.index] === undefined) {
    answerQuiz(Number(event.key) - 1);
    return true;
  }
  if (event.key === 'Enter' && quiz.answers[quiz.index] !== undefined && !event.target.closest?.('.quiz-actions button:not([data-next])')) {
    nextQuestion();
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Timestamped notes (stored per video in chrome.storage.local)
// ---------------------------------------------------------------------------
const notes = { key: null, items: [], draftTime: null, draftEnd: null, resumeAfter: false, draftFrame: null };

// A small picture of the video with each note (frames:<videoId> = { noteId: dataUrl }, this
// computer only). Taken when you start typing, so it shows the moment the note is pinned to.
const frames = { key: null, items: {} };
function grabFrame() {
  if (appSettings?.noteFrames === false || !api.isConnected()) return Promise.resolve(null);
  return api.send('noteFrame').then((response) => response?.frame || null).catch(() => null);
}
async function keepFrame(noteId, pending, t, end) {
  const frame = await pending;
  const key = frames.key;
  // Only a picture of the note's own moment (a quote saved from elsewhere in the transcript gets none).
  if (!frame || !key || frame.t < t - 2 || frame.t > (end ?? t) + 2) return;
  const stored = (await api.getLocal(key)) || {};
  stored[noteId] = frame.src;
  await api.setLocal(key, stored);
  if (frames.key === key) {
    frames.items = stored;
    renderNotes();
  }
}
const NOTE_PLACEHOLDER = 'Type a note… Enter saves, Shift+Enter adds a line';

async function loadNotes(id) {
  notes.key = id ? `notes:${id}` : null;
  frames.key = id ? `frames:${id}` : null;
  const [data, stored] = notes.key ? await Promise.all([api.getLocal(notes.key), api.getLocal(frames.key)]) : [null, null];
  notes.items = data?.items || [];
  frames.items = stored || {};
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
    li.className = note.bookmark ? 'note bookmark' : note.end ? 'note clip' : 'note';
    const time = document.createElement('button');
    time.type = 'button';
    time.className = 'note-time';
    if (note.end) {
      // A clip: its range plays on loop.
      time.classList.add('range');
      time.innerHTML = '<svg><use href="#i-loop"/></svg>';
      time.append(formatRange(note.t, note.end));
      time.title = 'Play this clip on loop';
      time.addEventListener('click', () => playClip(note));
    } else {
      time.textContent = formatTime(note.t);
      time.title = 'Jump to this moment';
      time.addEventListener('click', () => seekTo(note.t));
    }
    const text = document.createElement('p');
    text.className = 'note-text';
    text.textContent = note.text;
    if (frames.items[note.id]) {
      const img = document.createElement('img');
      img.className = 'note-frame';
      img.src = frames.items[note.id];
      img.alt = '';
      img.title = `The video at ${formatTime(note.t)} — click to jump there`;
      img.addEventListener('click', () => seekTo(note.t));
      text.append(img);
    }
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
    const link = document.createElement('button');
    link.type = 'button';
    if (note.end) {
      link.className = 'note-link';
      link.title = 'Copy a link that plays only this clip';
      link.setAttribute('aria-label', `Copy a link to the clip ${formatRange(note.t, note.end)}`);
      link.innerHTML = '<svg><use href="#i-link"/></svg>';
      link.addEventListener('click', () =>
        copyText(clipLink(note), `Clip link copied · plays ${formatRange(note.t, note.end)} only`));
    } else {
      link.hidden = true;
    }
    li.append(time, text, link, del);
    fragment.append(li);
  }
  el.noteList.replaceChildren(fragment);
  const clipCount = notes.items.filter((n) => n.end).length;
  el.clipsPlay.hidden = clipCount < 2 && !reelState;
  if (!reelState) setText(el.clipsPlayText, `Clips ${clipCount}`);
  const count = items.length;
  el.noteEmpty.hidden = count > 0;
  setText(el.notesCount, String(count));
  setText(el.tabNotesCount, String(count));
  el.tabNotesCount.hidden = count === 0;
  el.notesCopy.disabled = count === 0;
  el.notesDownload.disabled = false; // exports chapters and the transcript too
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
  notes.draftFrame = grabFrame();
  setText(el.noteStamp, formatTime(notes.draftTime));
  if (el.noteAutoPause.checked && !clock.paused) {
    notes.resumeAfter = true;
    setPaused(true);
  }
}

function endDraft() {
  notes.draftTime = null;
  notes.draftFrame = null;
  notes.draftEnd = null;
  el.noteCompose.classList.remove('clip');
  el.noteInput.placeholder = NOTE_PLACEHOLDER;
  if (notes.resumeAfter) setPaused(false);
  notes.resumeAfter = false;
}

function addNote(t, text, extra = {}, frame = grabFrame()) {
  if (!video.id) return;
  const note = { id: crypto.randomUUID(), t: Math.floor(t), text, ...extra };
  notes.items.push(note);
  saveNotes();
  renderNotes();
  keepFrame(note.id, frame, note.t, note.end);
}

const chapterTitleAt = (time) => chapters.list[chapterIndexAt(time)]?.title || '';

// Save the A–B loop as a clip: the note composer opens pinned to the range.
function startClipDraft() {
  if (loop.a === null || loop.b === null) {
    toast('Set A and B first, then save the clip', { error: true });
    return;
  }
  showView('notes');
  if (notes.resumeAfter) setPaused(false);
  notes.resumeAfter = false;
  notes.draftTime = Math.floor(loop.a);
  notes.draftEnd = Math.ceil(loop.b);
  setText(el.noteStamp, formatRange(notes.draftTime, notes.draftEnd));
  el.noteCompose.classList.add('clip');
  el.noteInput.placeholder = 'Name this clip… Enter saves (or leave blank)';
  el.noteInput.focus();
}

// YouTube's embed player can start and stop at exact seconds, so the link plays just the clip.
const clipLink = (note) =>
  `https://www.youtube.com/embed/${video.id}?start=${Math.floor(note.t)}&end=${Math.ceil(note.end)}&autoplay=1`;

// Play every clip of this video back to back.
let reelState = null;
function renderReel(reel) {
  reelState = reel;
  const playing = !!reel;
  setPressed(el.clipsPlay, playing);
  el.clipsPlay.querySelector('use').setAttribute('href', playing ? '#i-stop' : '#i-play');
  setText(el.clipsPlayText, playing ? `${reel.index + 1}/${reel.total} · Stop` : `Clips ${notes.items.filter((n) => n.end).length}`);
  el.clipsPlay.hidden = !playing && notes.items.filter((n) => n.end).length < 2;
}

async function toggleReel() {
  hold('reel');
  if (reelState) {
    if (await command('stopClips')) {
      renderReel(null);
      applyLoop({ a: null, b: null, enabled: false });
      toast('Stopped playing clips');
    }
    return;
  }
  const clips = notes.items.filter((n) => n.end).sort((x, y) => x.t - y.t);
  const response = await command('playClips', { clips: clips.map(({ t, end, text }) => ({ t, end, text })) });
  if (response?.reel) {
    renderReel(response.reel);
    toast(`Playing ${clips.length} clips back to back`);
  }
}

async function playClip(note) {
  await updateLoop({ a: note.t, b: note.end, enabled: true }, () => `Playing clip ${formatRange(note.t, note.end)} on loop`);
  seekTo(note.t);
}

function commitNote() {
  const text = el.noteInput.value.trim();
  const isClip = notes.draftEnd !== null;
  if ((!text && !isClip) || !video.id) return;
  const t = notes.draftTime ?? Math.floor(nowTime());
  if (isClip) {
    const end = notes.draftEnd;
    const chapter = chapterTitleAt(t);
    addNote(t, text || (chapter ? `Clip · ${chapter}` : 'Clip'), { end });
    toast(`Clip saved · ${formatRange(t, end)}`);
  } else {
    addNote(t, text, {}, notes.draftFrame || grabFrame());
    toast(`Note pinned at ${formatTime(t)}`);
  }
  el.noteInput.value = '';
  endDraft();
}

function notesMarkdown() {
  const items = [...notes.items].sort((x, y) => x.t - y.t);
  return [
    `# ${video.title || 'YouTube video'}`,
    '',
    `${video.author ? `${video.author} · ` : ''}https://youtu.be/${video.id}`,
    '',
    ...items.map((n) =>
      `- [${n.end ? formatRange(n.t, n.end) : formatTime(n.t)}](${momentLink(n.t)}) ${n.text.replace(/\n/g, '\n  ')}`),
    ''
  ].join('\n');
}

// ---- Export one video as a Markdown page (Obsidian properties, or plain) -------------------
const exportState = { format: 'obsidian' };

function videoPageMarkdown({ format, parts, transcriptLines }) {
  const obsidian = format === 'obsidian';
  const link = `https://www.youtube.com/watch?v=${video.id}`;
  const quote = (text) => `"${String(text || '').replace(/"/g, '\\"')}"`;
  const out = [];
  if (obsidian) {
    out.push('---', `title: ${quote(video.title)}`, `channel: ${quote(video.author)}`, `url: ${link}`,
      `duration: ${quote(formatTime(clock.duration))}`, `saved: ${new Date().toLocaleDateString('en-CA')}`,
      'tags: [youtube]', '---', '');
  }
  out.push(`# ${video.title || 'YouTube video'}`, '',
    `[▶ Watch on YouTube](https://youtu.be/${video.id})${video.author ? ` · ${video.author}` : ''}${clock.duration ? ` · ${formatTime(clock.duration)}` : ''}`, '');
  const items = [...notes.items].sort((x, y) => x.t - y.t);
  const plain = items.filter((n) => !n.end);
  const clips = items.filter((n) => n.end);
  if (parts.chapters && chapters.list.length) {
    out.push('## Chapters', '', ...chapters.list.map((c) => `- [${formatTime(c.start)}](${momentLink(c.start)}) ${c.title}`), '');
  }
  if (parts.notes && plain.length) {
    out.push('## Notes', '', ...plain.map((n) =>
      `- [${formatTime(n.t)}](${momentLink(n.t)}) ${n.bookmark ? '★ ' : ''}${n.text.replace(/\n/g, '\n  ')}`), '');
  }
  if (parts.clips && clips.length) {
    out.push('## Clips', '', ...clips.map((n) =>
      `- [${formatRange(n.t, n.end)}](${momentLink(n.t)}) ${n.text.replace(/\n/g, ' ')} · [play clip](${clipLink(n)})`), '');
  }
  if (parts.transcript && transcriptLines?.length) {
    const lines = [];
    let c = 0;
    for (const line of transcriptLines) {
      while (c < chapters.list.length && chapters.list[c].start <= line.start + 0.25) {
        lines.push('', `**${chapters.list[c].title || `Chapter ${c + 1}`}**`, '');
        c += 1;
      }
      lines.push(`[${formatTime(line.start)}](${momentLink(line.start)}) ${line.text}`);
    }
    if (obsidian) {
      // A collapsed callout keeps long transcripts out of the way.
      out.push('> [!quote]- Transcript', ...lines.map((l) => (l ? `> ${l}` : '>')), '');
    } else {
      out.push('## Transcript', ...lines, '');
    }
  }
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

function exportParts() {
  return Object.fromEntries(el.exportParts.map((box) => [box.dataset.exportPart, box.checked]));
}

async function exportTranscriptLines() {
  if (!exportParts().transcript) return null;
  if (transcript.status === 'ready' && transcript.videoId === video.id) return transcript.lines;
  try {
    const response = await api.send('getTranscript', savedTrack());
    return response?.ok ? response.lines : null;
  } catch {
    return null;
  }
}

async function renderExportPreview() {
  const lines = await exportTranscriptLines();
  const text = videoPageMarkdown({ format: exportState.format, parts: exportParts(), transcriptLines: lines });
  el.exportPreview.textContent = text.length > 4000 ? `${text.slice(0, 4000)}\n…` : text;
  return text;
}

function bindExport() {
  el.exportSheet.addEventListener('toggle', (event) => {
    if (event.newState !== 'open') return;
    setText(el.exportNotesCount, String(notes.items.filter((n) => !n.end).length));
    setText(el.exportClipsCount, String(notes.items.filter((n) => n.end).length));
    setText(el.exportChaptersCount, String(chapters.list.length));
    renderExportPreview();
  });
  el.exportFormats.forEach((btn) => btn.addEventListener('click', () => {
    exportState.format = btn.dataset.exportFormat;
    el.exportFormats.forEach((b) => setPressed(b, b === btn));
    renderExportPreview();
  }));
  el.exportParts.forEach((box) => box.addEventListener('change', renderExportPreview));
  el.exportCopy.addEventListener('click', async () => copyText(await renderExportPreview(), 'Page copied as Markdown'));
  el.exportPack.addEventListener('click', downloadStudyPack);
  el.exportAnki.addEventListener('click', downloadAnki);
  api.onShadowPhase(onShadowPhase);
  el.shadowCheck.addEventListener('click', toggleSpeakingCheck);
  el.shadowSave.addEventListener('click', togglePracticeSave);
  el.shadowStop.addEventListener('click', () => {
    if (['done', 'stopped'].includes(practice.phase)) closePractice();
    else command('stopShadow').then(() => setTimeout(closePractice, 300));
  });
  el.shadowPlay.addEventListener('click', () => {
    if (practice.lastUrl) new Audio(practice.lastUrl).play().catch(() => {});
  });
  el.shadowCard.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      el.shadowStop.click();
    }
  });
  el.exportDownload.addEventListener('click', async () => {
    const text = await renderExportPreview();
    downloadText(text, `${safeName(video.title || 'video')}.md`);
    toast('Saved to Downloads — drop it into your vault or Notion');
  });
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
  el.noteInput.addEventListener('keydown', (event) => {
    // Escape on an empty clip draft cancels the clip.
    if (event.key === 'Escape' && !el.noteInput.value && notes.draftEnd !== null) {
      event.preventDefault();
      endDraft();
    }
  });
  el.noteInput.addEventListener('blur', () => {
    if (!el.noteInput.value.trim() && notes.draftTime !== null && notes.draftEnd === null) endDraft();
  });
  // Re-pin the draft to the current moment (not for clips, which keep their range).
  el.noteStamp.addEventListener('click', () => {
    if (notes.draftTime === null || notes.draftEnd !== null) return;
    notes.draftTime = Math.floor(nowTime());
    setText(el.noteStamp, formatTime(notes.draftTime));
    el.noteInput.focus();
  });

  el.notesCopy.addEventListener('click', () => copyText(notesMarkdown(), 'Notes copied as Markdown'));
  bindExport();
  el.openLibrary.addEventListener('click', () => api.openLibrary(review.count ? '#review' : ''));
  el.clipsPlay.addEventListener('click', toggleReel);

  // Bookmarks from the global shortcut, or edits in the library, show up live.
  api.onLocalChange((changes) => {
    const change = notes.key && changes[notes.key];
    if (!change) return;
    const items = change.newValue?.items || [];
    if (JSON.stringify(items) === JSON.stringify(notes.items)) return;
    notes.items = items;
    renderNotes();
  });
}

// ---------------------------------------------------------------------------
// Global shortcuts (chrome.commands) listed in the shortcuts sheet
// ---------------------------------------------------------------------------
async function renderGlobalKeys() {
  let commands = [];
  try { commands = await api.getCommands(); } catch { /* not available */ }
  const fragment = document.createDocumentFragment();
  let unset = 0;
  for (const command of commands) {
    if (!command.shortcut) {
      unset += 1;
      continue;
    }
    const dt = document.createElement('dt');
    // "Alt+Shift+K" on Windows/Linux, "⌥⇧K" on macOS.
    const keys = command.shortcut.includes('+') ? command.shortcut.split('+') : [...command.shortcut];
    for (const key of keys) {
      const kbd = document.createElement('kbd');
      kbd.textContent = key;
      dt.append(kbd);
    }
    const dd = document.createElement('dd');
    dd.textContent = command.name === '_execute_action' ? 'Open OneClickYT' : command.description;
    fragment.append(dt, dd);
  }
  el.globalKeys.replaceChildren(fragment);
  setText(el.globalKeysHint, unset
    ? `These work even in another tab. ${unset} more (speed, chapters, forward) can be set under Change.`
    : 'These work even while you’re in another tab.');
}

// ---------------------------------------------------------------------------
// Command palette (Ctrl/⌘+K): every action by name, keyboard only
// ---------------------------------------------------------------------------
let appSettings = null;
const palette = { items: [], selected: 0 };

function paletteCommands() {
  const live = el.app.dataset.state !== 'idle';
  const list = [];
  const add = (group, label, run, { hint = '', keywords = '', needsVideo = true } = {}) => {
    if (!needsVideo || live) list.push({ group, label, run, hint, keywords });
  };
  add('Play', 'Play / pause', togglePlay, { hint: 'K' });
  add('Play', 'Back 10 seconds', () => seekBy(-10), { hint: 'J', keywords: 'rewind' });
  add('Play', 'Forward 10 seconds', () => seekBy(10), { hint: 'L', keywords: 'skip' });
  for (const speed of [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3]) add('Speed', `Speed ${speed}×`, () => setSpeed(speed), { keywords: `rate ${speed}` });
  el.rungs.filter((rung) => !rung.disabled).forEach((rung) =>
    add('Quality', `Quality ${QUALITY_LABELS[rung.dataset.quality]}`, () => rung.click(), { keywords: 'resolution hd' }));
  add('Volume', 'Mute / unmute', toggleMute, { hint: 'M', keywords: 'sound' });
  add('Volume', 'Volume 100%', () => setVolume(100), { keywords: 'sound reset' });
  add('Volume', 'Boost volume to 150%', () => setVolume(150), { keywords: 'louder' });
  add('Volume', 'Boost volume to 200%', () => setVolume(200), { keywords: 'louder max' });
  add('View', 'Mini player', togglePip, { hint: 'I', keywords: 'picture in picture pip' });
  add('View', 'Theater mode', toggleTheater, { hint: 'T' });
  add('View', 'Open in side panel', () => el.panelBtn.click(), { needsVideo: false, keywords: 'sidebar' });
  add('Loop', 'Set loop start (A)', () => setLoopPoint('a'), { hint: 'A' });
  add('Loop', 'Set loop end (B)', () => setLoopPoint('b'), { hint: 'B' });
  add('Loop', 'Loop A–B', () => setLoopMode('ab'));
  add('Loop', 'Repeat the whole video', () => setLoopMode('all'));
  add('Loop', 'Loop off', () => setLoopMode('off'));
  add('Loop', 'Save A–B as a clip', startClipDraft, { hint: 'C' });
  add('Capture', 'Copy the current frame', copyFrame, { hint: 'S', keywords: 'screenshot image' });
  add('Capture', 'Save the frame as PNG', saveFrame, { keywords: 'screenshot download' });
  add('Capture', 'Copy a link at this moment', () => el.linkCopy.click(), { keywords: 'share url timestamp' });
  add('Chapters', 'Next chapter', () => jumpChapter(1), { hint: '.' });
  add('Chapters', 'Previous chapter', () => jumpChapter(-1), { hint: ',' });
  chapters.list.forEach((chapter, i) => add('Chapter', `${formatTime(chapter.start)}  ${chapter.title || `Chapter ${i + 1}`}`,
    () => seekTo(chapter.start), { keywords: 'go to jump' }));
  add('Transcript', 'Search the transcript', () => { showView('chapters'); setContentsMode('transcript', { focusSearch: true }); setReading(false); }, { hint: '/' });
  add('Transcript', 'Reading mode', () => { showView('chapters'); setContentsMode('transcript'); setReading(true); }, { hint: 'R', keywords: 'article read' });
  if (kp.can.points) add('Transcript', 'Key points', () => { showView('chapters'); setContentsMode('transcript'); openKeypoints(); }, { hint: 'G', keywords: 'summary summarise ai gist' });
  if (kp.can.quiz) add('Transcript', 'Quiz me on this video', () => { showView('chapters'); setContentsMode('transcript'); openQuiz(); }, { hint: 'Q', keywords: 'test questions check ai' });
  add('Notes', 'New note', () => { showView('notes'); el.noteInput.focus(); }, { hint: 'N' });
  add('Notes', 'Share a study pack of this video', downloadStudyPack, { keywords: 'export friend file json' });
  add('Notes', 'Export this video to Anki', downloadAnki, { keywords: 'flashcards deck cards study words' });
  for (const times of [2, 3, 5]) add('Shadowing', `Repeat each line ${times} times`, () => setShadowPrefs({ times }), { keywords: 'speak practice' });
  for (const rate of [0.5, 0.75, 1]) add('Shadowing', `Shadowing speed ${rate}×`, () => setShadowPrefs({ rate }), { keywords: 'speak practice slow' });
  add('Shadowing', 'Stop shadowing', () => command('stopShadow'), { keywords: 'speak practice' });
  add('Shadowing', 'Speaking check on / off', toggleSpeakingCheck, { keywords: 'microphone record pronunciation speak score' });
  add('Notes', 'Export this video as a page', () => { showView('notes'); el.exportSheet.showPopover(); }, { keywords: 'markdown obsidian notion download' });
  add('Notes', 'Open the notes library', () => api.openLibrary(), { needsVideo: false });
  add('Notes', `Review notes${review.count ? ` (${review.count} due)` : ''}`, () => api.openLibrary('#review'), { needsVideo: false, keywords: 'spaced flashcards' });
  add('Smart', `${appSettings?.sponsorBlock ? 'Stop' : 'Start'} skipping sponsors`, () => el.sbSwitch.click(), { keywords: 'sponsorblock' });
  add('Smart', `${appSettings?.silenceSkip ? 'Stop' : 'Start'} skipping silences`, () => el.silenceSwitch.click());
  add('Smart', `${appSettings?.skipAds ? 'Stop' : 'Start'} skipping ads`, () => el.skipAdsBtn.click());
  add('Smart', `Auto HD ${appSettings?.autoHD ? 'off' : 'on'}`, () => el.autoHDBtn.click());
  add('Smart', 'Hide or highlight…', () => el.blockSheet.showPopover(), { needsVideo: false, keywords: 'block filter channel word' });
  add('Smart', 'Focus schedule…', () => { showView('smart'); el.scheduleSheet.showPopover(); }, { keywords: 'work hours' });
  add('Smart', 'Watch time and weekly report…', () => { showView('smart'); el.goalSheet.showPopover(); }, { keywords: 'goal stats' });
  add('Picture', 'Mirror the video', () => el.mirrorBtn.click(), { keywords: 'flip' });
  add('Picture', 'Reset picture', () => el.filtersReset.click(), { keywords: 'brightness contrast colour' });
  for (const [view, label] of [['controls', 'Controls'], ['tools', 'Tools'], ['chapters', 'Contents'], ['notes', 'Notes'], ['smart', 'Smart']]) {
    add('Go to', `${label} tab`, () => showView(view), { keywords: 'tab view' });
  }
  for (const theme of THEMES) {
    add('Theme', `${theme[0].toUpperCase()}${theme.slice(1)} theme`, () => {
      if (!appSettings) return;
      appSettings.theme = theme;
      applyTheme(theme);
      api.setSetting('theme', theme);
    }, { needsVideo: false, keywords: 'dark light appearance' });
  }
  add('Help', 'Keyboard shortcuts', () => el.keysSheet.showPopover(), { hint: '?', needsVideo: false });
  return list;
}

// Every word of the query must appear (in order of typing) in the label, group or keywords.
function paletteScore(item, query) {
  if (!query) return 1;
  const haystack = `${item.label} ${item.group} ${item.keywords}`.toLowerCase();
  let score = 0;
  for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    const at = haystack.indexOf(word);
    if (at < 0) return 0;
    score += at === 0 ? 3 : item.label.toLowerCase().includes(word) ? 2 : 1;
  }
  return score;
}

function renderPalette() {
  const query = el.paletteInput.value.trim();
  palette.items = paletteCommands()
    .map((item) => ({ item, score: paletteScore(item, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 60)
    .map((entry) => entry.item);
  palette.selected = Math.min(palette.selected, Math.max(0, palette.items.length - 1));
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = palette.items.map((item, i) => {
    const li = document.createElement('li');
    li.id = `cmd-${i}`;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', String(i === palette.selected));
    const group = document.createElement('span');
    group.className = 'group';
    group.textContent = item.group;
    const label = document.createElement('span');
    // Bold the first typed word where it appears in the label.
    const at = words.length ? item.label.toLowerCase().indexOf(words[0]) : -1;
    if (at >= 0) {
      const strong = document.createElement('b');
      strong.textContent = item.label.slice(at, at + words[0].length);
      label.append(item.label.slice(0, at), strong, item.label.slice(at + words[0].length));
    } else {
      label.textContent = item.label;
    }
    li.append(group, label);
    if (item.hint) {
      const hint = document.createElement('small');
      hint.textContent = item.hint;
      li.append(hint);
    }
    li.addEventListener('mousemove', () => selectPalette(i, false));
    li.addEventListener('click', () => runPalette(i));
    return li;
  });
  if (!rows.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'No command matches';
    rows.push(empty);
  }
  el.paletteList.replaceChildren(...rows);
  el.paletteInput.setAttribute('aria-activedescendant', palette.items.length ? `cmd-${palette.selected}` : '');
}

function selectPalette(index, scroll = true) {
  if (!palette.items.length) return;
  palette.selected = (index + palette.items.length) % palette.items.length;
  [...el.paletteList.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === palette.selected)));
  el.paletteInput.setAttribute('aria-activedescendant', `cmd-${palette.selected}`);
  if (scroll) el.paletteList.children[palette.selected]?.scrollIntoView({ block: 'nearest' });
}

function runPalette(index) {
  const item = palette.items[index];
  if (!item) return;
  el.palette.hidePopover();
  item.run();
}

function togglePalette() {
  if (el.palette.matches(':popover-open')) {
    el.palette.hidePopover();
    return;
  }
  document.querySelectorAll('[popover]:popover-open').forEach((open) => open.hidePopover());
  el.paletteInput.value = '';
  palette.selected = 0;
  renderPalette();
  el.palette.showPopover();
  el.paletteInput.focus();
}

function bindPalette() {
  el.paletteInput.addEventListener('input', () => {
    palette.selected = 0;
    renderPalette();
  });
  el.paletteInput.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      selectPalette(palette.selected + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      selectPalette(palette.selected - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      runPalette(palette.selected);
    }
    event.stopPropagation(); // typing here never triggers the single-key shortcuts
  });
}

// ---------------------------------------------------------------------------
// Spaced review: how many notes are due (reviewing happens in the library)
// ---------------------------------------------------------------------------
const review = { count: 0 };

async function refreshReviewCount() {
  try {
    const all = await api.getReviewData();
    review.count = globalThis.OneClickReview.dueItems(all).items.length;
  } catch {
    review.count = 0;
  }
  el.reviewCount.hidden = review.count === 0;
  setText(el.reviewCount, String(review.count));
  el.openLibrary.title = review.count
    ? `${review.count} to review today — opens the library in review mode`
    : 'All your notes, across every video';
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
  el.panelBtn.addEventListener('click', () => api.openSidePanel().catch(() =>
    toast('The side panel needs Chrome 116 or newer', { error: true })));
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
  el.clipSave.addEventListener('click', startClipDraft);
  el.frameCopy.addEventListener('click', copyFrame);
  el.frameSave.addEventListener('click', saveFrame);
  el.linkCopy.addEventListener('click', () => {
    const t = nowTime();
    copyText(momentLink(t), `Link copied · starts at ${formatTime(t)}`);
  });

  el.noteFrames.checked = settings.noteFrames !== false;
  el.noteFrames.addEventListener('change', () => {
    settings.noteFrames = el.noteFrames.checked;
    api.setSetting('noteFrames', settings.noteFrames);
  });

  [
    [el.resumeSwitch, 'resume', 'Resume'],
    [el.channelSpeedSwitch, 'channelSpeed', 'Speed per channel'],
    [el.memorySwitch, 'videoMemory', 'Per-video memory']
  ].forEach(([chip, key, label]) => {
    setPressed(chip, settings[key]);
    chip.addEventListener('click', () => {
      settings[key] = !settings[key];
      setPressed(chip, settings[key]);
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
  bindFilters();
  bindSmart(settings);
  bindTranscript();
  bindReading();
  bindKeypoints();
  bindAutoChapters();
  bindPalette();
  renderGlobalKeys();
  el.shortcutsEdit.addEventListener('click', () => api.openShortcuts());

  // Keyboard shortcuts, mirroring YouTube's own where they exist.
  const shortcuts = {
    '?': () => el.keysSheet.togglePopover(),
    a: () => setLoopPoint('a'),
    b: () => setLoopPoint('b'),
    s: copyFrame,
    c: startClipDraft,
    ',': () => jumpChapter(-1),
    '.': () => jumpChapter(1),
    n: () => {
      showView('notes');
      el.noteInput.focus();
    },
    '/': () => {
      showView('chapters');
      setContentsMode('transcript', { focusSearch: !reading.on });
    },
    r: () => {
      showView('chapters');
      setContentsMode('transcript');
      setReading(!reading.on);
    },
    g: () => {
      if (!kp.can.points) return;
      showView('chapters');
      setContentsMode('transcript');
      if (el.kpCard.hidden || kp.mode !== 'points') openKeypoints();
      else closeKeypoints();
    },
    q: () => {
      if (!kp.can.quiz) return;
      showView('chapters');
      setContentsMode('transcript');
      if (el.kpCard.hidden || kp.mode !== 'quiz') openQuiz();
      else closeKeypoints();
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
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      togglePalette();
      return;
    }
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
      focus: { recs: false, comments: false, shorts: false, endcards: false },
      sponsorBlock: false, sbCategories: ['sponsor', 'selfpromo', 'interaction'], silenceSkip: false,
      videoMemory: true, blockOn: true, blockButton: true, blockRules: [],
      blockComments: true, blockMinLength: 0, blockMaxAge: 0,
      focusSchedule: { on: false, days: [1, 2, 3, 4, 5], from: '09:00', to: '17:00' },
      hideWatched: 0, dailyGoal: 0, goalAction: 'remind', noteFrames: true
    }),
    api.connect()
  ]);
  applyTheme(settings.theme);
  // The permission can be revoked from chrome://extensions; reflect that.
  if (settings.sponsorBlock && !(await api.hasSponsorPermission())) {
    settings.sponsorBlock = false;
    api.setSetting('sponsorBlock', false);
  }
  appSettings = settings;
  [el.chapterList, el.noteList, el.transcriptList, el.transcriptRead, el.blockGroups].forEach(watchScroll);
  bindTabs();
  bindControls(settings);
  refreshReviewCount();
  bindBlock(settings);
  bindSchedule(settings);
  bindGoal(settings);

  const showConnection = (result) => {
    if (result === 'not-youtube') showIdle('Open any YouTube video and your controls appear here.');
    else if (result === 'unreachable') showIdle('Couldn’t connect to this tab. Reload the YouTube page and try again.', { offerYouTube: false, offerReload: true });
    else if (result === 'stale') {
      showIdle(`OneClickYT was updated to v${api.version}. Reload this YouTube tab once to use the new version.`,
        { offerYouTube: false, offerReload: true, title: 'Almost ready' });
    }
  };

  let live = false;
  const goLive = async () => {
    if (api.isConnected()) await poll();
    if (live) return;
    live = true;
    requestAnimationFrame(animateProgress);
    api.send('flushStats').catch(() => {}).finally(refreshSaved);
    setInterval(() => { if (api.isConnected() && !document.hidden) poll(); }, POLL_MS);
  };

  // Reload the tab (after an update), then reconnect once it has loaded again.
  el.reloadTab.addEventListener('click', async () => {
    el.reloadTab.disabled = true;
    setText(el.emptyText, 'Reloading the tab…');
    await api.reloadTab();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 700));
      const result = await api.connect();
      if (result === 'ok') {
        el.reloadTab.disabled = false;
        el.reloadTab.hidden = true;
        toast(`Ready — OneClickYT v${api.version}`);
        await goLive();
        return;
      }
    }
    el.reloadTab.disabled = false;
    setText(el.emptyText, 'The tab is still loading. Open OneClickYT again in a moment.');
  });

  if (isPanel) {
    // The side panel outlives tab switches: reconnect whenever the active tab changes.
    let reconnectTimer;
    api.onTabChange(() => {
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(async () => {
        const result = await api.connect();
        showConnection(result);
        if (result === 'ok') poll();
      }, 250);
    });
    showConnection(connection);
    await goLive();
    return;
  }

  if (connection !== 'ok') {
    showConnection(connection);
    return;
  }

  // Pull this tab's unsaved time-saved seconds into storage, then show them (in goLive).
  await goLive();
})();

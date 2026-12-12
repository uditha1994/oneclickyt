// The speaking check's shared parts, used by the popup (shadowing a line) and the library
// (saying a saved line in review): opening the microphone, recognising speech, comparing what
// was said with the line, and timing the voice.
globalThis.OneClickSpeak ??= (() => {
  const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  const ASR_KEY = 'oneclickyt-asr'; // 'off' once this browser's speech service has failed
  const asrOff = () => { try { return localStorage.getItem(ASR_KEY) === 'off'; } catch { return false; } };
  const canRecognise = () => !!Recognition && !asrOff();

  async function micState() {
    try { return (await navigator.permissions.query({ name: 'microphone' })).state; } catch { return 'prompt'; }
  }

  // The microphone with a level meter. Throws getUserMedia's errors (NotAllowedError, NotFoundError).
  async function openMic() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    const samples = new Float32Array(analyser.fftSize);
    ctx.createMediaStreamSource(stream).connect(analyser);
    ctx.resume().catch(() => {}); // starts suspended when the click's gesture has run out
    return {
      stream, ctx, analyser,
      level() {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const v of samples) sum += v * v;
        return Math.sqrt(sum / samples.length);
      },
      close() {
        stream.getTracks().forEach((track) => track.stop());
        ctx.close().catch(() => {});
      }
    };
  }

  // Speech recognition for one try. `heard` fills in as you speak; `ended` resolves when it stops.
  // On-device recognition is used where the browser offers it (audio then stays on this computer).
  let localAsr = null;
  async function recognise(lang) {
    const session = { heard: '', error: '', on: false, ended: null, recognition: null };
    if (!canRecognise()) return session;
    try {
      const recognition = new Recognition();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      if (typeof Recognition.available === 'function' && localAsr === null) {
        try { localAsr = (await Recognition.available({ langs: [lang], processLocally: true })) === 'available'; } catch { localAsr = false; }
      }
      if (localAsr && 'processLocally' in recognition) recognition.processLocally = true;
      recognition.onresult = (event) => {
        session.heard = [...event.results].map((result) => result[0]?.transcript || '').join(' ').trim();
      };
      recognition.onerror = (event) => {
        session.error = event.error;
        // No speech service in this browser (Brave, offline, blocked): stop trying for good.
        if (['network', 'service-not-allowed'].includes(event.error)) {
          try { localStorage.setItem(ASR_KEY, 'off'); } catch { /* storage blocked */ }
        }
      };
      session.ended = new Promise((resolve) => { recognition.onend = resolve; });
      recognition.start();
      session.recognition = recognition;
      session.on = true;
    } catch {
      session.on = false;
    }
    return session;
  }

  // Whether a try's words can be trusted for a score.
  const wordsUsable = (session) => session.on && !/network|service-not-allowed|not-allowed|language-not-supported|audio-capture/.test(session.error || '');

  // ---- Comparing what you said with the line ----
  const NO_SPACES = /^(ja|zh|th|lo|km|my)\b/i;
  const WORD = /[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu;
  const foldWord = (word) => word.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’-]/g, '');
  function lineTokens(text, lang) {
    if (NO_SPACES.test(lang)) return [...text].filter((c) => /[\p{L}\p{N}]/u.test(c)).map(foldWord);
    return (text.match(WORD) || []).map(foldWord);
  }
  function nearlySame(a, b) {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
    // One letter added, dropped or changed ("colour" / "color").
    let i = 0;
    while (i < a.length && a[i] === b[i]) i += 1;
    return a.slice(i + (a.length >= b.length ? 1 : 0)) === b.slice(i + (b.length >= a.length ? 1 : 0));
  }
  // Which target words were said, in order (longest common subsequence).
  function matchWords(target, heard) {
    const n = target.length;
    const m = heard.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        dp[i][j] = nearlySame(target[i], heard[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const hit = new Set();
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (nearlySame(target[i], heard[j]) && dp[i][j] === dp[i + 1][j + 1] + 1) { hit.add(i); i += 1; j += 1; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) i += 1;
      else j += 1;
    }
    return hit;
  }
  // Score 0–100 and the words that landed, or null when the line has no words.
  function score(text, heard, lang) {
    const target = lineTokens(text, lang);
    if (!target.length) return null;
    const hit = matchWords(target, lineTokens(heard, lang));
    return { score: Math.round((100 * hit.size) / target.length), hit };
  }

  // The line as text and spans, each word marked hit or miss.
  function markedParts(text, lang, hit) {
    const parts = [];
    const mark = (word, index) => {
      const span = document.createElement('span');
      span.className = hit.has(index) ? 'hit' : 'miss';
      span.textContent = word;
      return span;
    };
    let index = 0;
    if (NO_SPACES.test(lang)) {
      for (const c of text) {
        if (/[\p{L}\p{N}]/u.test(c)) parts.push(mark(c, index++));
        else parts.push(c);
      }
      return parts;
    }
    let last = 0;
    for (const match of text.matchAll(WORD)) {
      if (match.index > last) parts.push(text.slice(last, match.index));
      parts.push(mark(match[0], index++));
      last = match.index + match[0].length;
    }
    if (last < text.length) parts.push(text.slice(last));
    return parts;
  }

  // The level that counts as voice: well above the room's own noise (its quietest moments),
  // but never above clear speech, so a recording that's mostly talking still counts.
  function noiseThreshold(levels) {
    if (!levels.length) return 0.012;
    const sorted = levels.map(([, level]) => level).sort((a, b) => a - b);
    return Math.min(0.03, Math.max(0.006, sorted[Math.floor(sorted.length * 0.1)] * 2.5));
  }

  // How long you spoke: from the first to the last stretch above the noise, ignoring single
  // clicks. levels: [[ms, rms], …]
  function voicedSeconds(levels) {
    if (levels.length < 4) return 0;
    const threshold = noiseThreshold(levels);
    let first = -1;
    let last = -1;
    for (let i = 1; i < levels.length; i += 1) {
      if (levels[i][1] > threshold && levels[i - 1][1] > threshold) {
        if (first < 0) first = levels[i - 1][0];
        last = levels[i][0];
      }
    }
    return first < 0 ? 0 : (last - first) / 1000;
  }

  // Roughly how long a line takes to say at 1× (captions carry no end times).
  const estimateSeconds = (text, lang) => Math.max(0.8, String(text).length / (NO_SPACES.test(lang || '') ? 6 : 13) + 0.6);

  const verdict = (value) => (value >= 85 ? 'Great — every word landed' : value >= 60 ? 'Close — try the red words again' : 'Keep going — listen once more');
  const level = (value) => (value == null ? 'none' : value >= 85 ? 'high' : value >= 60 ? 'mid' : 'low');
  const pace = (spoke, speaker) => {
    const ratio = speaker ? spoke / speaker : 1;
    return ratio > 1.3 ? 'a bit slow' : ratio < 0.7 ? 'a bit fast' : 'good pace';
  };

  return {
    Recognition, canRecognise, micState, openMic, recognise, wordsUsable,
    NO_SPACES, lineTokens, nearlySame, matchWords, score, markedParts, noiseThreshold, voicedSeconds, estimateSeconds, verdict, level, pace
  };
})();

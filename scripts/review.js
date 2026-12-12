// Spaced review of notes and clips, shared by the library (to review) and the popup (to count).
// Each note gets a Leitner step: "Got it" moves it up a step (seen again 1, 3, 7, 16, then 35
// days later), "Again" sends it back to the start. A note that has never been reviewed is due
// a day after its video's notes were last saved. State lives in chrome.storage.local as
// reviewState: { "<videoId>:<noteId>" | "vocab:<id>" | "line:<id>": { step, due, at, retired? } },
// where `at` is when it was last graded (sync keeps the most recent grading).
// Lines saved from the speaking check (speech.items with `saved`) are reviewed too.
globalThis.OneClickReview ??= (() => {
  const DAY = 86400000;
  const INTERVALS = [1, 3, 7, 16, 35]; // days
  const DAILY_LIMIT = 20;
  const NOTE_KEY = /^notes:([\w-]{6,20})$/;

  const keyOf = (videoId, noteId) => `${videoId}:${noteId}`;

  // Everything due now, oldest first, up to the daily limit (minus what was already reviewed today).
  function dueItems(all, now = Date.now()) {
    const state = all.reviewState || {};
    const reviewedToday = (all.reviewLog?.day === new Date(now).toLocaleDateString('en-CA')) ? all.reviewLog.count || 0 : 0;
    const items = [];
    for (const [storageKey, record] of Object.entries(all)) {
      const match = storageKey.match(NOTE_KEY);
      if (!match || !Array.isArray(record?.items)) continue;
      for (const note of record.items) {
        const key = keyOf(match[1], note.id);
        const entry = state[key];
        if (entry?.retired) continue;
        const due = entry?.due ?? (record.updatedAt || now) + DAY;
        if (due <= now) items.push({ key, videoId: match[1], video: record, note, step: entry?.step ?? 0, due });
      }
    }
    // Saved words (vocabulary) are reviewed the same way.
    for (const word of all.vocab?.items || []) {
      const key = `vocab:${word.id}`;
      const entry = state[key];
      if (entry?.retired) continue;
      const due = entry?.due ?? (word.addedAt || now) + DAY;
      if (due <= now) items.push({ key, kind: 'word', word, videoId: word.videoId, step: entry?.step ?? 0, due });
    }
    // Lines to say again (saved from the speaking check, or scored low there).
    for (const line of all.speech?.items || []) {
      if (!line.saved) continue;
      const key = `line:${line.id}`;
      let entry = state[key];
      // Saved again after "Done with it": it starts over.
      if (entry?.retired) {
        if (!((line.savedAt || 0) > (entry.at || 0))) continue;
        entry = null;
      }
      const due = entry?.due ?? (line.savedAt || now) + DAY;
      if (due <= now) items.push({ key, kind: 'line', line, videoId: line.videoId, step: entry?.step ?? 0, due });
    }
    items.sort((a, b) => a.due - b.due);
    return { items: items.slice(0, Math.max(0, DAILY_LIMIT - reviewedToday)), total: items.length, reviewedToday };
  }

  // The next state of one note after a review. grade: 'again' | 'good' | 'retire'.
  function grade(entry, gradeName, now = Date.now()) {
    if (gradeName === 'retire') return { ...entry, retired: true, at: now };
    const step = gradeName === 'good' ? Math.min(INTERVALS.length - 1, (entry?.step ?? -1) + 1) : 0;
    return { step, due: now + INTERVALS[step] * DAY, at: now };
  }

  // Days until the next review if the note is marked "Got it" now (for the button hint).
  const nextInterval = (entry) => INTERVALS[Math.min(INTERVALS.length - 1, (entry?.step ?? -1) + 1)];

  // Quiz me: the one key word to blank out of a note (the longest uncommon one), in notes of four
  // words or more. Bookmarks stay whole. Used by review cards and the Anki export.
  const CLOZE_STOP = new Set(('about after again also because before being could every first great other really should ' +
    'something their there these thing things think those through where which while would your').split(' '));
  function clozeWord(note) {
    if (note.bookmark) return null;
    const words = String(note.text || '').match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu) || [];
    if (words.length < 4) return null;
    const candidates = words.filter((w) => (w.length >= 5 || /\d/.test(w)) && !CLOZE_STOP.has(w.toLowerCase()));
    return candidates.sort((a, b) => b.length - a.length)[0] || null;
  }

  return { dueItems, grade, nextInterval, keyOf, clozeWord, DAILY_LIMIT };
})();

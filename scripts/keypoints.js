// Key points from a transcript, made on this computer by Chrome's built-in model (the
// Summarizer API, Gemini Nano). Nothing is sent anywhere. The transcript is cut into sections
// (the video's chapters, or even slices), each is summarised as a few points, and each point
// is pinned to the transcript line it's closest to, so it can be clicked or saved as a note.
globalThis.OneClickKeyPoints ??= (() => {
  const OPTIONS = { type: 'key-points', format: 'markdown', length: 'short' };
  const MAX_SECTIONS = 12;

  // Which languages the model can read and write here: { input, output } or null.
  async function languages(Summarizer, lang) {
    if (!Summarizer?.availability) return null;
    const base = String(lang || 'en').split('-')[0].toLowerCase();
    for (const output of [base, 'en']) {
      try {
        const state = await Summarizer.availability({ ...OPTIONS, expectedInputLanguages: [base], outputLanguage: output });
        if (state !== 'unavailable') return { input: base, output, state };
      } catch { /* option not supported */ }
    }
    return null;
  }

  // Sections of the transcript: chapters when the video has them (big ones split), otherwise
  // even slices, never more than MAX_SECTIONS. lines: [{ start, text }], chapters: [{ start, title }].
  function sections(lines, chapters = [], { target } = {}) {
    if (!lines.length) return [];
    const total = lines.reduce((n, line) => n + line.text.length + 1, 0);
    const size = target || Math.min(6000, Math.max(2500, Math.ceil(total / MAX_SECTIONS)));
    const groups = [];
    if (chapters.length > 1) {
      chapters.forEach((chapter, i) => {
        const end = chapters[i + 1]?.start ?? Infinity;
        const part = lines.filter((line) => line.start >= chapter.start - 0.5 && line.start < end - 0.5);
        if (part.length) groups.push({ title: chapter.title || '', lines: part });
      });
    } else {
      groups.push({ title: '', lines });
    }
    // Split anything too long into even slices.
    const out = [];
    for (const group of groups) {
      const length = group.lines.reduce((n, line) => n + line.text.length + 1, 0);
      const pieces = Math.max(1, Math.ceil(length / size));
      const per = Math.ceil(group.lines.length / pieces);
      for (let i = 0; i < group.lines.length; i += per) {
        out.push({ title: group.title, part: pieces > 1 ? Math.floor(i / per) + 1 : 0, lines: group.lines.slice(i, i + per) });
      }
    }
    // Too many (lots of short chapters): merge neighbours until it fits.
    while (out.length > MAX_SECTIONS) {
      let best = 0;
      for (let i = 1; i < out.length - 1; i += 1) {
        if (out[i].lines.length + out[i + 1].lines.length < out[best].lines.length + out[best + 1].lines.length) best = i;
      }
      const [a, b] = out.splice(best, 2);
      out.splice(best, 0, { title: a.title === b.title ? a.title : [a.title, b.title].filter(Boolean).join(' · '), part: 0, lines: [...a.lines, ...b.lines] });
    }
    return out.map((section) => ({
      ...section,
      from: section.lines[0].start,
      text: section.lines.map((line) => line.text).join(' ').replace(/\s+/g, ' ').trim()
    }));
  }

  // The points of a Markdown list ("- …", "* …", "1. …").
  function parsePoints(markdown) {
    return String(markdown || '').split('\n')
      .map((line) => line.trim().match(/^(?:[-*•]|\d+[.)])\s+(.*)$/)?.[1] ?? '')
      .map((text) => text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').trim())
      .filter((text) => text.length > 2);
  }

  // The line a point is about: the one sharing the most of its words (rare words count more).
  const WORD = /[\p{L}\p{N}]{3,}/gu;
  const words = (text) => (String(text).toLowerCase().match(WORD) || []);
  function locate(point, lines) {
    if (!lines.length) return 0;
    const counts = new Map();
    for (const line of lines) for (const w of new Set(words(line.text))) counts.set(w, (counts.get(w) || 0) + 1);
    const wanted = new Set(words(point));
    let best = 0;
    let bestScore = -1;
    lines.forEach((line, i) => {
      // The next line counts half, so a point that spans a line break still lands near it.
      const own = new Set(words(line.text));
      const next = new Set(words(lines[i + 1]?.text || ''));
      let score = 0;
      for (const w of wanted) score += (own.has(w) ? 1 : next.has(w) ? 0.5 : 0) / (counts.get(w) || 1);
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    return best;
  }

  // Summarise section by section. onSection({ index, total, section, points }) fires as each
  // one is ready; onDownload(fraction) while Chrome downloads the model. Returns all sections.
  async function run({ Summarizer, lines, chapters, title, lang, onSection, onDownload, signal }) {
    const langs = await languages(Summarizer, lang);
    if (!langs) throw Object.assign(new Error('unavailable'), { code: 'unavailable' });
    const summarizer = await Summarizer.create({
      ...OPTIONS,
      expectedInputLanguages: [langs.input],
      outputLanguage: langs.output,
      sharedContext: `The transcript of a YouTube video${title ? ` titled "${title}"` : ''}. Write short, concrete key points a viewer would want to remember.`,
      signal,
      monitor(m) { m.addEventListener('downloadprogress', (event) => onDownload?.(event.loaded)); }
    });
    const parts = sections(lines, chapters);
    const results = [];
    try {
      for (const [index, section] of parts.entries()) {
        if (signal?.aborted) break;
        const context = section.title ? `This part is the chapter "${section.title}".` : undefined;
        let text = section.text;
        let markdown = '';
        // Too long for the model: keep halving.
        for (let tries = 0; tries < 4; tries += 1) {
          try {
            markdown = await summarizer.summarize(text, { context, signal });
            break;
          } catch (error) {
            if (error?.name !== 'QuotaExceededError') throw error;
            text = text.slice(0, Math.floor(text.length / 2));
          }
        }
        const points = parsePoints(markdown).map((point) => {
          const at = locate(point, section.lines);
          return { text: point, t: section.lines[at].start };
        });
        const result = { title: section.title, part: section.part, from: section.from, points };
        results.push(result);
        onSection?.({ index, total: parts.length, section: result });
      }
    } finally {
      summarizer.destroy?.();
    }
    return results;
  }

  return { languages, sections, parsePoints, locate, run, OPTIONS };
})();

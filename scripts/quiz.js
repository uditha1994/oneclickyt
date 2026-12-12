// A quiz about the video, written on this computer by Chrome's built-in model (the Prompt API,
// Gemini Nano). One multiple-choice question per part of the transcript, each pinned to the
// line it's about, so a wrong answer can jump straight to the moment that explains it.
// Needs OneClickKeyPoints (scripts/keypoints.js) for sections and pinning.
globalThis.OneClickQuiz ??= (() => {
  const SCHEMA = {
    type: 'object',
    properties: {
      question: { type: 'string' },
      choices: { type: 'array', items: { type: 'string' }, minItems: 4, maxItems: 4 },
      answer: { type: 'integer', minimum: 0, maximum: 3 },
      why: { type: 'string' }
    },
    required: ['question', 'choices', 'answer', 'why'],
    additionalProperties: false
  };
  const NAMES = { en: 'English', es: 'Spanish', ja: 'Japanese', fr: 'French', de: 'German', pt: 'Portuguese', it: 'Italian', ko: 'Korean', zh: 'Chinese', hi: 'Hindi' };

  const expectations = (input, output) => ({
    expectedInputs: [{ type: 'text', languages: [...new Set([input, 'en'])] }],
    expectedOutputs: [{ type: 'text', languages: [output] }]
  });

  // { input, output, state } the model can work with here, or null.
  async function languages(LanguageModel, lang) {
    if (!LanguageModel?.availability) return null;
    const base = String(lang || 'en').split('-')[0].toLowerCase();
    for (const output of [base, 'en']) {
      try {
        const state = await LanguageModel.availability(expectations(base, output));
        if (state !== 'unavailable') return { input: base, output, state };
      } catch { /* option not supported */ }
    }
    return null;
  }

  // A sound question: four different non-empty choices and an answer among them.
  function validate(raw) {
    let q = raw;
    if (typeof raw === 'string') {
      try { q = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { return null; }
    }
    const choices = Array.isArray(q?.choices) ? q.choices.map((c) => String(c || '').trim()) : [];
    const question = String(q?.question || '').trim();
    const answer = Number(q?.answer);
    if (!question || choices.length !== 4 || choices.some((c) => !c) || !(answer >= 0 && answer <= 3)) return null;
    if (new Set(choices.map((c) => c.toLowerCase())).size !== 4) return null;
    return { question, choices, answer, why: String(q.why || '').trim() };
  }

  // The same question with its choices in a random order (models like to put the answer first).
  function shuffle(q, random = Math.random) {
    const order = [0, 1, 2, 3];
    for (let i = 3; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return { ...q, choices: order.map((i) => q.choices[i]), answer: order.indexOf(q.answer) };
  }

  // `count` parts spread over the whole video.
  function pickSections(lines, chapters, count) {
    const all = OneClickKeyPoints.sections(lines, chapters);
    if (all.length <= count) return all;
    return Array.from({ length: count }, (_, i) => all[Math.floor(((i + 0.5) * all.length) / count)]);
  }

  // Writes up to `count` questions; onQuestion({ index, total, question }) as each is ready.
  async function run({ LanguageModel, lines, chapters, title, lang, count = 5, onQuestion, onDownload, signal }) {
    const langs = await languages(LanguageModel, lang);
    if (!langs) throw Object.assign(new Error('unavailable'), { code: 'unavailable' });
    const language = NAMES[langs.output] || 'English';
    const base = await LanguageModel.create({
      ...expectations(langs.input, langs.output),
      signal,
      monitor(m) { m.addEventListener('downloadprogress', (event) => onDownload?.(event.loaded)); },
      initialPrompts: [{
        role: 'system',
        content: `You write one multiple-choice question about a part of a video transcript. Ask about something the part actually says — a fact, a reason or a step — not about the speaker or the video itself. Give four short choices, exactly one of them correct, with believable wrong ones. "answer" is the index (0–3) of the correct choice. "why" says in one sentence why it's right. Write in ${language}.`
      }]
    });
    const parts = pickSections(lines, chapters, count);
    const questions = [];
    try {
      for (const [index, part] of parts.entries()) {
        if (signal?.aborted) break;
        const session = await base.clone({ signal });
        try {
          const text = part.text.length > 3500 ? part.text.slice(0, 3500) : part.text;
          const prompt = `${title ? `Video: "${title}".\n` : ''}${part.title ? `Chapter: "${part.title}".\n` : ''}Transcript part:\n"""${text}"""\nWrite one question about it.`;
          let q = null;
          // A malformed answer gets one more try.
          for (let tries = 0; tries < 2 && !q; tries += 1) {
            q = validate(await session.prompt(prompt, { responseConstraint: SCHEMA, signal }));
          }
          if (!q) continue;
          q = shuffle(q);
          const at = OneClickKeyPoints.locate(`${q.question} ${q.choices[q.answer]}`, part.lines);
          const question = { ...q, t: part.lines[at].start, from: part.from, chapter: part.title };
          questions.push(question);
          onQuestion?.({ index: questions.length - 1, total: parts.length, question });
        } finally {
          session.destroy?.();
        }
      }
    } finally {
      base.destroy?.();
    }
    return questions;
  }

  return { languages, validate, shuffle, pickSections, run, SCHEMA };
})();

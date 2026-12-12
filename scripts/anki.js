// Anki export, shared by the library (everything) and the popup (one video).
// Builds a tab-separated text file with Anki's file headers (Anki 2.1.54+):
//   GUID · Deck · Front · Back · Tags
// The GUID is stable per note or word, so exporting again later updates the cards you already
// have instead of adding copies. No note type is named (its name depends on Anki's language), so
// the file goes into whichever two-field type is picked in the import window — "Basic" by default.
// Needs OneClickReview.clozeWord (scripts/review.js).
globalThis.OneClickAnki ??= (() => {
  const esc = (value) => String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // One TSV field: no tabs, line breaks as <br>.
  const field = (html) => String(html).replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
  const tag = (value) => String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  const deckName = (value) => String(value || '').replace(/[\t\r\n"]/g, ' ').replace(/\s+/g, ' ').trim()
    .split('::').map((part) => part.trim()).filter(Boolean).join('::') || 'OneClickYT';

  const formatTime = (seconds) => {
    const s = Math.max(0, Math.floor(seconds || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  };
  const momentUrl = (id, t) => `https://youtu.be/${id}?t=${Math.floor(t || 0)}`;
  const clipUrl = (id, note) => `https://www.youtube.com/embed/${id}?start=${Math.floor(note.t)}&end=${Math.ceil(note.end)}&autoplay=1`;
  const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // The text with every whole-word `word` wrapped by wrap(escapedWord).
  function markWord(text, word, wrap) {
    if (!word) return esc(text);
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])(${escapeRegExp(word)})(?=$|[^\\p{L}\\p{N}])`, 'giu');
    let out = '';
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      const at = match.index + match[1].length;
      out += esc(text.slice(last, at)) + wrap(esc(match[2]));
      last = at + match[2].length;
    }
    return out + esc(text.slice(last));
  }

  const source = (video, note) => {
    const range = note.end ? `${formatTime(note.t)}–${formatTime(note.end)}` : formatTime(note.t);
    return `<a href="${momentUrl(video.id, note.t)}">▶ ${range} · ${esc(video.title || 'YouTube video')}</a>`
      + (video.author ? `<br><small>${esc(video.author)}</small>` : '');
  };

  const thumb = (id) => `<br><img src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt="" style="max-width:320px;width:100%;border-radius:8px">`;

  // The frame saved with a note, as an Anki media file (only when sending through AnkiConnect:
  // a text file can't carry pictures).
  const frameFile = (video, note) => `oneclickyt-${video.id}-${note.id}.jpg`;
  const frameImg = (name) => `<br><img src="${name}" alt="" style="max-width:320px;width:100%;border-radius:8px">`;

  function noteRow(video, note, deck, thumbs, frames) {
    const kind = note.end ? 'clip' : note.bookmark ? 'bookmark' : 'note';
    const word = OneClickReview.clozeWord(note);
    const where = `<small>${esc(video.title || 'YouTube video')} · ${note.end ? 'clip' : 'note'} at ${formatTime(note.t)}</small>`;
    const front = word
      ? `${markWord(note.text, word, () => '<b>[…]</b>')}<br><br>${where}`
      : `What did you ${note.bookmark ? 'mark' : 'note'} here?<br><br>${where}`;
    const back = `${word ? markWord(note.text, word, (w) => `<b>${w}</b>`) : esc(note.text)}<br><br>${source(video, note)}`
      + (note.end ? `<br><a href="${clipUrl(video.id, note)}">Play the clip</a>` : '');
    const frame = frames?.[video.id]?.[note.id];
    const media = frame ? [{ filename: frameFile(video, note), data: String(frame).split(',')[1] || '' }] : [];
    const picture = media.length ? frameImg(media[0].filename) : thumbs ? thumb(video.id) : '';
    const tags = ['oneclickyt', `oneclickyt::${kind}`, video.author && `channel::${tag(video.author)}`].filter(Boolean);
    const row = [`ocyt-${video.id}-${note.id}`, `${deck}::${kind === 'clip' ? 'Clips' : 'Notes'}`, front, back + picture, tags.join(' ')];
    row.media = media;
    return row;
  }

  function wordRow(word, video, deck, thumbs) {
    const sentence = word.sentence ? markWord(word.sentence, word.word, (w) => `<u>${w}</u>`) : '';
    const front = `<b style="font-size:1.5em">${esc(word.word)}</b>${sentence ? `<br><br>${sentence}` : ''}`;
    const parts = [
      word.meaning ? `<b>${esc(word.meaning)}</b>` : '<i>No meaning saved yet</i>',
      word.alt && `<i>${esc(word.alt)}</i>`,
      word.videoId && `<a href="${momentUrl(word.videoId, word.t)}">▶ ${formatTime(word.t)} · ${esc(word.title || video?.title || 'YouTube video')}</a>`
    ].filter(Boolean);
    const author = video?.author;
    const tags = ['oneclickyt', 'oneclickyt::word', word.lang && `lang::${tag(word.lang)}`, author && `channel::${tag(author)}`].filter(Boolean);
    const back = parts.join('<br><br>') + (thumbs && word.videoId ? thumb(word.videoId) : '');
    return [`ocyt-w-${word.id}`, `${deck}::Words`, front, back, tags.join(' ')];
  }

  // What would be exported, without building the file.
  function count({ videos = [], words = [] }) {
    const notes = videos.flatMap((video) => video.items || []);
    return {
      notes: notes.filter((n) => !n.end && !n.bookmark).length,
      clips: notes.filter((n) => n.end).length,
      bookmarks: notes.filter((n) => !n.end && n.bookmark).length,
      words: words.length
    };
  }

  // videos: [{ id, title, author, items }], words: saved vocabulary entries.
  // include: { notes, clips, bookmarks, words } → booleans; thumbs adds the video's thumbnail
  // (a YouTube image URL, so it shows when studying online); frames ({ videoId: { noteId: dataUrl } })
  // puts each note's own frame there instead, as a media file (rows[i].media). Returns { text, cards, rows }.
  function build({ videos = [], words = [], include = {}, deck = 'OneClickYT', thumbs = false, frames = null }) {
    const base = deckName(deck);
    const rows = [];
    for (const video of videos) {
      for (const note of [...(video.items || [])].sort((a, b) => a.t - b.t)) {
        const kind = note.end ? 'clips' : note.bookmark ? 'bookmarks' : 'notes';
        if (include[kind] && String(note.text || '').trim()) rows.push(noteRow(video, note, base, thumbs, frames));
      }
    }
    if (include.words) {
      const byId = new Map(videos.map((video) => [video.id, video]));
      for (const word of [...words].sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0))) {
        if (String(word.word || '').trim()) rows.push(wordRow(word, byId.get(word.videoId), base, thumbs));
      }
    }
    const header = ['#separator:tab', '#html:true', '#guid column:1', '#deck column:2', '#tags column:5'];
    const text = [...header, ...rows.map((row) => row.map(field).join('\t'))].join('\n') + '\n';
    return { text, cards: rows.length, rows };
  }

  return { build, count, deckName };
})();

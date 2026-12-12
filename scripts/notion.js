// Notion sync: a "YouTube notes" database in a page you pick, with one page per video.
// Uses your own internal integration token (notion.so/profile/integrations), kept on this
// computer only. Runs in the service worker (live, as notes change) and the library (connect).
//
// Each video page starts with a callout OneClickYT keeps (the anchor). Below it come the blocks
// OneClickYT writes — notes, bookmarks, clips — and then a divider. On every change only those
// blocks are replaced, put back right after the anchor; anything you write in Notion below the
// divider stays. state.pages[videoId] = { pageId, anchorId, blocks: [ids], hash }.
globalThis.OneClickNotion ??= (() => {
  const API = 'https://api.notion.com/v1';
  const VERSION = '2022-06-28';
  const GAP = 340; // Notion allows about three requests a second
  const MAX_TEXT = 1900; // a rich-text piece holds 2000 characters
  const thumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  const watchUrl = (id, t) => `https://youtu.be/${id}${t ? `?t=${Math.floor(t)}` : ''}`;
  const clipUrl = (id, note) => `https://www.youtube.com/embed/${id}?start=${Math.floor(note.t)}&end=${Math.ceil(note.end)}&autoplay=1`;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const formatTime = (seconds) => {
    const s = Math.max(0, Math.floor(seconds || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  };

  // The page or database id in a Notion link (or a bare id), with dashes.
  function idFrom(link) {
    const raw = String(link || '').trim();
    const hex = raw.replace(/[?#].*$/, '').match(/([0-9a-f]{32})\/?$/i)?.[1]
      || raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0].replace(/-/g, '');
    if (!hex) return '';
    const h = hex.toLowerCase();
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  // ---- Requests ---------------------------------------------------------------------------
  let last = 0;
  async function request(token, method, path, body, { base = API, fetch: doFetch = fetch, signal } = {}) {
    for (let tries = 0; ; tries += 1) {
      const gap = last + GAP - Date.now();
      if (gap > 0) await wait(gap);
      last = Date.now();
      if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
      let response;
      try {
        response = await doFetch(`${base}${path}`, {
          method,
          signal,
          headers: { Authorization: `Bearer ${token}`, 'Notion-Version': VERSION, 'Content-Type': 'application/json' },
          body: body ? JSON.stringify(body) : undefined
        });
      } catch (error) {
        if (error?.name === 'AbortError') throw error;
        throw Object.assign(new Error('Can’t reach Notion. Check your connection.'), { code: 'offline' });
      }
      if (response.status === 429 && tries < 4) {
        await wait((Number(response.headers.get('Retry-After')) || 1) * 1000);
        continue;
      }
      if ((response.status === 502 || response.status === 503) && tries < 2) {
        await wait(1500);
        continue;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const code = response.status === 401 ? 'token' : response.status === 404 ? 'missing' : data.code || 'http';
        throw Object.assign(new Error(data.message || `Notion answered ${response.status}`), { code, status: response.status });
      }
      return data;
    }
  }

  // ---- Content ----------------------------------------------------------------------------
  const text = (content, { link, bold, color } = {}) => {
    const pieces = [];
    const value = String(content ?? '');
    for (let i = 0; i < Math.max(1, value.length); i += MAX_TEXT) {
      pieces.push({
        type: 'text',
        text: { content: value.slice(i, i + MAX_TEXT), link: link ? { url: link } : null },
        annotations: { bold: !!bold, italic: false, strikethrough: false, underline: false, code: false, color: color || 'default' }
      });
    }
    return pieces;
  };
  const block = (type, rich, extra = {}) => ({ object: 'block', type, [type]: { rich_text: rich, ...extra } });

  function anchorBlock(video) {
    return block('callout', [
      ...text('Watch on YouTube', { link: watchUrl(video.id), bold: true }),
      ...text(' · OneClickYT keeps everything down to the line in step with your notes. Write your own below the line — it stays.', { color: 'gray' })
    ], { icon: { type: 'emoji', emoji: '▶️' }, color: 'gray_background' });
  }

  // The blocks OneClickYT writes for a video (after the anchor).
  function videoBlocks(video) {
    const items = [...(video.items || [])].sort((a, b) => a.t - b.t);
    const notes = items.filter((n) => !n.end);
    const clips = items.filter((n) => n.end);
    const out = [];
    if (notes.length) {
      out.push(block('heading_2', text('Notes')));
      for (const note of notes) {
        out.push(block('bulleted_list_item', [
          ...text(formatTime(note.t), { link: watchUrl(video.id, note.t), bold: true }),
          ...text(` ${note.bookmark ? '★ ' : ''}${note.text || ''}`)
        ]));
      }
    }
    if (clips.length) {
      out.push(block('heading_2', text('Clips')));
      for (const clip of clips) {
        out.push(block('bulleted_list_item', [
          ...text(`${formatTime(clip.t)}–${formatTime(clip.end)}`, { link: watchUrl(video.id, clip.t), bold: true }),
          ...text(` ${clip.text || 'Clip'} `),
          ...text('▶ play', { link: clipUrl(video.id, clip), color: 'gray' })
        ]));
      }
    }
    out.push({ object: 'block', type: 'divider', divider: {} });
    return out;
  }

  function properties(video) {
    const updated = new Date(video.updatedAt || Date.now()).toISOString().slice(0, 10);
    return {
      Name: { title: text(video.title || video.id).slice(0, 1) },
      Channel: { rich_text: video.author ? text(video.author).slice(0, 1) : [] },
      Link: { url: watchUrl(video.id) },
      Notes: { number: (video.items || []).length },
      Updated: { date: { start: updated } }
    };
  }

  // Short fingerprint of what would be written, to skip unchanged videos.
  function hashOf(video) {
    const source = JSON.stringify([properties(video), videoBlocks(video)]);
    let h = 5381;
    for (let i = 0; i < source.length; i += 1) h = ((h * 33) ^ source.charCodeAt(i)) >>> 0;
    return `${source.length}:${h.toString(36)}`;
  }

  // ---- Connect ----------------------------------------------------------------------------
  // Checks the token and the page, then makes the database there (or uses the one made before).
  async function connect({ token, link, databaseId, ...options }) {
    const me = await request(token, 'GET', '/users/me', null, options).catch((error) => {
      throw error.code === 'token' ? Object.assign(new Error('Notion didn’t accept that token. Copy it again from your integration’s page.'), { code: 'token' }) : error;
    });
    const workspace = me.bot?.workspace_name || 'your workspace';
    if (databaseId) {
      try {
        const db = await request(token, 'GET', `/databases/${databaseId}`, null, options);
        if (!db.archived) return { databaseId, workspace, url: db.url };
      } catch (error) {
        if (error.code !== 'missing') throw error;
      }
    }
    const parentId = idFrom(link);
    if (!parentId) throw Object.assign(new Error('Paste the link of a Notion page (Share → Copy link).'), { code: 'link' });
    let page;
    try {
      page = await request(token, 'GET', `/pages/${parentId}`, null, options);
    } catch (error) {
      if (error.code === 'missing') {
        throw Object.assign(new Error('Notion can’t see that page yet. Open it, choose ••• → Connections, and add your integration.'), { code: 'share' });
      }
      throw error;
    }
    const db = await request(token, 'POST', '/databases', {
      parent: { type: 'page_id', page_id: page.id },
      icon: { type: 'emoji', emoji: '📺' },
      title: text('YouTube notes'),
      properties: {
        Name: { title: {} },
        Channel: { rich_text: {} },
        Link: { url: {} },
        Notes: { number: { format: 'number' } },
        Updated: { date: {} }
      }
    }, options);
    return { databaseId: db.id, workspace, url: db.url };
  }

  // ---- Sync -------------------------------------------------------------------------------
  // Appends blocks (100 at a time) after `after`, or at the end. Returns the new blocks' ids.
  async function append(token, pageId, blocks, after, options) {
    const ids = [];
    for (let i = 0; i < blocks.length; i += 100) {
      const chunk = blocks.slice(i, i + 100);
      const body = { children: chunk };
      if (after) body.after = after;
      const { results = [] } = await request(token, 'PATCH', `/blocks/${pageId}/children`, body, options);
      // Notion returns the new blocks; older versions returned every child, so pick them out.
      let made = results;
      if (results.length !== chunk.length) {
        const at = after ? results.findIndex((r) => r.id === after) : -1;
        made = at >= 0 ? results.slice(at + 1, at + 1 + chunk.length) : results.slice(-chunk.length);
      }
      ids.push(...made.map((r) => r.id));
      after = ids.at(-1);
    }
    return ids;
  }

  async function createPage(token, databaseId, video, options) {
    const page = await request(token, 'POST', '/pages', {
      parent: { database_id: databaseId },
      icon: { type: 'emoji', emoji: '📺' },
      cover: { type: 'external', external: { url: thumb(video.id) } },
      properties: properties(video)
    }, options);
    const [anchorId, ...blocks] = await append(token, page.id, [anchorBlock(video), ...videoBlocks(video)], null, options);
    return { pageId: page.id, anchorId, blocks, hash: hashOf(video), url: page.url };
  }

  async function updatePage(token, record, video, options) {
    await request(token, 'PATCH', `/pages/${record.pageId}`, { properties: properties(video), archived: false }, options);
    for (const id of record.blocks || []) {
      try {
        await request(token, 'DELETE', `/blocks/${id}`, null, options);
      } catch (error) {
        if (error.code !== 'missing' && error.status !== 400) throw error; // already gone
      }
    }
    let blocks;
    try {
      blocks = await append(token, record.pageId, videoBlocks(video), record.anchorId, options);
      return { ...record, blocks, hash: hashOf(video) };
    } catch (error) {
      if (error.code === 'missing') throw error;
      // The anchor was deleted in Notion: put a new one (and the notes) at the end.
      const [anchorId, ...rest] = await append(token, record.pageId, [anchorBlock(video), ...videoBlocks(video)], null, options);
      return { ...record, anchorId, blocks: rest, hash: hashOf(video) };
    }
  }

  // A video whose notes are all gone: its page goes to Notion's trash, unless you wrote in it.
  async function removePage(token, record, options) {
    try {
      const ours = new Set([record.anchorId, ...(record.blocks || [])]);
      const { results = [], has_more: more } = await request(token, 'GET', `/blocks/${record.pageId}/children?page_size=100`, null, options);
      if (more || results.some((r) => !ours.has(r.id))) return 'kept';
      await request(token, 'PATCH', `/pages/${record.pageId}`, { archived: true }, options);
      return 'removed';
    } catch (error) {
      if (error.code === 'missing') return 'removed';
      throw error;
    }
  }

  // videos: [{ id, title, author, updatedAt, items }]. Returns { state, created, updated, removed, kept, failed, errors }.
  async function sync({ token, databaseId, videos, state = {}, onProgress, ...options }) {
    const pages = { ...(state.pages || {}) };
    const result = { created: 0, updated: 0, removed: 0, kept: 0, unchanged: 0, failed: 0, errors: [] };
    const live = videos.filter((video) => (video.items || []).length);
    const liveIds = new Set(live.map((video) => video.id));
    const gone = Object.keys(pages).filter((id) => !liveIds.has(id));
    const todo = live.filter((video) => pages[video.id]?.hash !== hashOf(video));
    result.unchanged = live.length - todo.length;
    let done = 0;
    const total = todo.length + gone.length;
    for (const video of todo) {
      try {
        const record = pages[video.id];
        if (record) {
          try {
            pages[video.id] = await updatePage(token, record, video, options);
            result.updated += 1;
          } catch (error) {
            if (error.code !== 'missing' && !/archived/i.test(error.message)) throw error;
            pages[video.id] = await createPage(token, databaseId, video, options); // page deleted in Notion
            result.created += 1;
          }
        } else {
          pages[video.id] = await createPage(token, databaseId, video, options);
          result.created += 1;
        }
      } catch (error) {
        if (error?.name === 'AbortError' || ['token', 'offline'].includes(error.code)) throw Object.assign(error, { partial: { pages } });
        result.failed += 1;
        result.errors.push(`${video.title || video.id}: ${error.message}`);
      }
      onProgress?.(++done, total);
    }
    for (const id of gone) {
      try {
        const outcome = await removePage(token, pages[id], options);
        result[outcome] += 1;
        delete pages[id];
      } catch (error) {
        if (error?.name === 'AbortError' || ['token', 'offline'].includes(error.code)) throw Object.assign(error, { partial: { pages } });
        result.failed += 1;
      }
      onProgress?.(++done, total);
    }
    return { ...result, state: { pages } };
  }

  return { idFrom, connect, sync, request, videoBlocks, anchorBlock, properties, hashOf, formatTime, API, VERSION };
})();

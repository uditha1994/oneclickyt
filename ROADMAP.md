# OneClickYT Roadmap — features for professionals

Research date: November 2026. Sources are store listings and docs of the most-used YouTube
extensions (Enhancer for YouTube, Unhook, Jump Cutter, SpeedMemory, TubeNotes, YT SideNotes,
SponsorBlock), plus notes on how YouTube's player and caption data can be reached.

## Who "professionals" are here
- **Learners & researchers**: long lectures, conference talks, tutorials. Need notes with
  timestamps, resuming, repeating hard sections, fast-but-clear playback.
- **Educators & trainers**: clip a section, capture slides/frames, share a link to an exact moment.
- **Creators, marketers & analysts**: study competitors' videos frame by frame, capture
  thumbnails/frames, keep a log of findings.
- **Everyone at work**: a YouTube without the recommendation rabbit hole.

## What the market shows
| Need | Proven by | Status in OneClickYT |
|------|-----------|----------------------|
| Timestamped notes + export to Notion/Obsidian | TubeNotes, YT SideNotes | **v1.3** |
| Loop a section (A–B repeat) | Enhancer for YouTube | **v1.3** |
| Frame screenshot | Enhancer for YouTube | **v1.3** |
| Hide recommendations / comments / Shorts | Unhook (~800k users) | **v1.3** |
| Remember speed per channel | YouTube SpeedMemory | **v1.3** |
| Resume long videos where you stopped | (gap: no popular tool does it well) | **v1.3** |
| Share a link at the current moment | built into many tools | **v1.3** |
| Skip sponsor / intro / outro segments | SponsorBlock (public API) | **v1.4** |
| Skip silences in lectures | Jump Cutter, Silence Skipper | **v1.4** |
| Chapter navigation | YouTube itself (hard to reach in the player) | **v1.4** |
| Brightness / contrast / mirror | Enhancer for YouTube | **v1.4** |
| Time-saved stats | SmartPlay | **v1.4** |
| Transcript search & export | YTubeTranscript, TubeNotes | **v1.5** |
| Shortcuts that work from any tab | Video Speed Controller, Enhancer | **v1.5** |
| One library for all notes | TubeNotes, YT SideNotes | **v1.5** |
| Named clips / highlights | Enhancer (A–B), Glasp | **v1.6** |
| Notes on every computer | TubeNotes (account), Notion | **v1.6** |
| Block channels / keywords | BlockTube, Channel Blocker | **v1.7** |
| Side panel workspace | YT SideNotes | **v1.7** |
| Hide by length / age, filter comments | BlockTube, Unhook | **v1.8** |
| Focus on a schedule | Unhook (paid), LeechBlock | **v1.8** |
| Hide watched, playlist length | Enhancer, YT Playlist Duration | **v1.9** |
| Daily watch-time limit | YouTube "Take a break", StayFocusd | **v1.9** |
| Highlight videos you care about | BlockTube (no), PocketTube | **v1.10** |
| Obsidian / Notion page export | YT SideNotes, Glasp | **v1.10** |
| Reading view, spaced review | Readwise, LingQ, Anki | **v1.11** |
| Command palette | Raycast-style launchers | **v1.11** |
| Dual subtitles for learners | Language Reactor | **v1.12** |
| Auto chapters | YouTube (some videos only) | **v1.12** |
| Vocabulary + shadowing | Language Reactor, LingQ | **v1.13** |
| Shareable study packs | Quizlet sets, Anki decks | **v1.13** |
| Anki export | Language Reactor, Readwise | **v1.14** |
| Pronunciation check | ELSA, Language Reactor | **v1.14** |
| AI summary of a video | many "Summary" extensions | Later (needs an API key / backend) |

## v1.3 — built now (Pro Tools)
1. **Timestamped notes** — a note is anchored to the moment you *started typing*, optional
   auto-pause while typing, click a note to jump, export as Markdown (copy or download .md)
   with clickable `youtu.be/…?t=` links. Stored locally per video.
2. **A–B loop** — set A and B at the current time, loop just that section, region shown on
   the seek bar; plus "repeat whole video".
3. **Frame capture** — copy the current frame to the clipboard (paste into slides/docs) or save
   it as PNG named after the video and timestamp.
4. **Copy link at current time** — `https://youtu.be/<id>?t=<seconds>` in one click.
5. **Resume where you left off** — for videos over 5 minutes; a small in-player "Start over"
   button undoes it. Ignored when the link already has a `t=` timestamp.
6. **Speed per channel** — the speed you choose is remembered for that channel and applied
   automatically to its next videos.
7. **Focus mode** — independently hide recommendations (home feed + sidebar), comments, Shorts
   and end-screen cards.
8. New shortcuts: `A` / `B` set loop points, `N` new note, `S` copy frame.

## v1.4 — built now (Smart skipping)
1. **Skip sponsors & filler** (opt-in) — SponsorBlock community segments for sponsor,
   self-promotion, intro, outro and reminders. Uses the hash-prefix endpoint, so only 4 hex
   characters of the video ID's SHA-256 leave the browser. Needs an optional host permission,
   requested the first time it's turned on. Every skip has an in-player **Undo**.
2. **Skip silences** (opt-in) — an analyser on the audio fast-forwards quiet parts (2.5× your
   speed, never above 4×) and drops back the moment speech returns.
3. **Chapter navigator** — chapters from YouTube's page data, or from timestamps in the
   description; jump, step with `,` / `.`, loop a chapter in one click; dividers on the seek bar
   and the current chapter in the now-playing strip.
4. **Picture** — brightness, contrast and colour sliders, plus mirror.
5. **Time saved** — versus watching at 1×, split into speed, silences, sponsors and ads,
   in total and for today.

## v1.5 — built now (Study tools)
1. **Transcript** in the Contents tab — follows playback, chapter headings between the lines, search with matches
   marked on the seek bar, quote a line into notes, export as text or Markdown, any caption language.
   How it works: YouTube now signs its caption requests, so bare caption URLs come back empty. A passive
   PerformanceObserver notes the signed URL when the player loads captions; if they're off, captions are switched on
   for ~0.2 s with the text hidden, then restored. That URL serves every track as timed JSON. No network code is patched.
2. **Shortcuts anywhere in Chrome** via `chrome.commands`: play/pause, back 10 s and bookmark by default, plus
   forward, speed and chapter commands you can bind. They reach the YouTube tab you used last, with an on-screen
   confirmation in the player and a badge on the toolbar icon.
3. **Bookmark the moment** (`Alt+Shift+B`): a note at the current time, named after the chapter.
4. **Notes library** page: all notes across videos, search, inline edit, bookmarks filter, export everything as one
   Markdown file, JSON backup and restore (merges, never overwrites).
5. **Per-video memory** for picture settings and loop points, restored with an in-player Reset / Clear.

## v1.6 — built now (Clips & sync)
1. **Clips** — save the A–B loop as a named clip (`C`, or the scissors button in Tools). A clip is a note with an
   end time, so it shows up in the Notes tab, the library and every export; click its range to play it on loop.
2. **Passages from the transcript** — `Shift`+click a second line to select several, then save them as one clip
   (quoted text, exact range) or copy them.
3. **Library**: All / Bookmarks / Clips filter, ranges on clips.
4. **Sync notes** across computers on the same Chrome profile (opt-in, `chrome.storage.sync`). Copies are merged,
   not overwritten: notes combine by id, and deletions travel as small markers that expire after 60 days, so two
   computers can't erase each other's changes. Videos over Chrome's 8 KB item limit stay local and are listed.

## v1.7 — built now (Your YouTube, your rules)
1. **Hide from YouTube** — channels, words / phrases and single videos disappear from the home feed, search, the watch
   sidebar and Shorts. A ⊘ button on every thumbnail offers "hide this channel", "just this video" and title words to
   pick as topics, each with Undo. The popup's sheet takes words, `@handles` or pasted links, shows hits per rule and
   per day, can hide the current channel in one click, and has Peek and Pause. Matching is Unicode-aware whole words;
   rules sync through `chrome.storage.sync`; channel pages and playlists you open are left alone.
2. **Play clips back to back** — a video's clips as a highlight reel, then it pauses.
3. **Clip links** — YouTube's embed `start` / `end` parameters, so a shared link plays only the clip.
4. **Side panel** — the whole remote in `chrome.sidePanel`, following the active tab, with full-height transcript and notes.

## v1.8 — built now (Smarter filters)
1. **Hide suggestions by length or age** on Home and the watch sidebar (not search): read from the thumbnail's duration
   badge and the "3w ago" line. English YouTube UI for age.
2. **Comment filter** with the same rules: words hide comments, `@channel` rules hide that person's comments; a matching
   top comment hides its thread.
3. **Focus schedule**: focus mode only on chosen days and hours (presets, custom times, overnight windows), shared logic
   in `schedule.js`, re-checked every 30 s.

## v1.9 — built now (Watch with intent)
1. **Hide watched videos** from suggestions: YouTube's progress bar (signed in) plus OneClickYT's own record of how much
   of each video you played (saved in 10 % steps, last 3,000 videos). "Watched" (90 %+) or "Half or more".
2. **Playlist planner**: total and remaining length (unloaded videos estimated from the average), time at a chosen
   speed, a daily pace to finish by a date, and a clickable list. Works next to a video and on playlist pages.
3. **Daily watch-time goal**: wall-clock watching per day (ads excluded, 30 days kept), a ring and 7-day bars in the
   popup, and an in-player reminder at the goal and every 30 minutes after — or an automatic pause.

## v1.10 — built now (Make it yours)
1. **Highlight filter**: words, phrases or `@channels` get a yellow ring and a "★ word" label on matching thumbnails
   (hiding always wins). Added from the ★ type in the Hidden sheet or "Highlight this channel" in the ⊘ menu.
2. **Export a whole video** as one Markdown page: properties (Obsidian), chapters, notes, clips with embed links, and
   the transcript (a collapsed callout in Obsidian, a section in plain Markdown). Also per video from the library.
3. **Weekly report** in the watch-time sheet: top channels, topics (words shared by several videos first), and the
   change versus the previous week, from a per-video watch log kept for 30 days.

## v1.11 — built now (Study flow)
1. **Reading mode** for the transcript: paragraphs under chapter headings, a serif reading face, the current line
   marked as the video plays; select words and **Save quote** stores them as a note with the exact range.
2. **Spaced review** (`scripts/review.js`): Leitner steps of 1, 3, 7, 16 and 35 days, up to 20 reviews a day, in a
   focused review dialog in the library (`1` Again / `2` Got it / `3` Done with it). The popup shows how many are due.
3. **Command palette** (`Ctrl`/`⌘`+`K`): ~60 commands — playback, speed, quality, loop and clips, capture, chapters by
   name, transcript, notes, smart features, tabs, theme — filtered as you type and run with Enter.

## v1.12 — built now (Learn in any language)
1. **Dual-language transcript**: a second language under each line and after each reading-mode paragraph — another
   caption track, or YouTube's machine translation (`tlang`) of the main one into 150+ languages. The two tracks are
   lined up by time; copy and export keep both.
2. **Quiz me (cloze) cards** in review: the longest uncommon word of a note is hidden (same width, no letters, so
   screen readers can't read it early) until `Space`; bookmarks and short notes stay whole.
3. **Auto chapters** for videos without any: cuts near even intervals at the longest pause after a finished
   sentence, titled with each part's most particular words (TF-IDF, with a fallback to its opening words). On a real
   18-minute lecture, each of the 4 cuts landed within about a minute of one of the video's real chapter starts.

## v1.13 — built now (Practise and share)
1. **Vocabulary builder**: Save word from a double-click (line view) or a selection (reading mode), with an optional
   meaning typed in place; each word keeps its sentence, translation and timestamp. A **Words** view in the library
   (search, edit meanings, delete with Undo) and word cards in spaced review (word first, Space shows the meaning,
   sentence and translation).
2. **Shadowing practice**: plays one line N times at a slower speed, pausing for your turn after each (the line's own
   length plus a moment), stops if you move the video, and restores your speed. Repeats and speed in the palette.
3. **Study packs**: `.oneclickyt.json` files with one video's notes, clips and words; export from the popup or the
   library, import with Import or by dropping files on the library (merged by id, nothing overwritten).

## v1.14 — built now (Take it further)
1. **Anki export** (`scripts/anki.js`): words, notes, clips and (optionally) bookmarks as a tab-separated file with
   Anki's file headers — GUID, deck and tags columns. Words: word + sentence in front, meaning, translation and a link
   behind; notes hide their Quiz me word; clips link to an embed that plays only the clip. Stable GUIDs mean exporting
   again updates the cards instead of copying them. From the library (with counts, a deck name, "only what's shown" and
   a preview of the first card) or one video from the popup.
2. **Sync saved words** across computers with notes: 16 hashed buckets in `chrome.storage.sync` in a compact form
   (sentences cut to 120 characters there only), the later edit wins per word, deletions travel as markers that an Undo
   can beat, and words use at most 48 KB so notes keep room. Tested with a two-computer simulation (join, edit, delete,
   undo, ties, overflow).
3. **Speaking check** in shadowing: a practice card follows the content script's phases; during your turn it records
   (to play back), measures how long you spoke against the speaker, and — where the browser has speech recognition —
   lines your words up with the line's (longest common subsequence, one-letter slips allowed) for a score. In Brave
   (no speech service) it falls back to pace and playback and says so. The microphone is granted once on `mic.html`.

## v1.15 — built now (Keep practising)
1. **Review progress on every computer**: `reviewState` syncs in 4 `review:*` items as `[step, dueMinute, gradedMinute]`
   (−1 = done with it); the most recent grading wins per card, ties resolve the same way everywhere, at most 12 KB with
   the most recently graded first. Every grading now records `at`, and the library re-reads the schedule before saving
   a grade. Two-computer simulation: join, later grading wins, retired cards, a grade travelling, idle with no writes,
   overflow within budget.
2. **Speaking history** (`speech` in local storage, 500 lines plus every saved one): tries, last and best score per
   line. Under 70 % puts a line into spaced review unless you took it out; the card's 🕘 button toggles it. The library
   gets a **Speaking** view (score, tries, last practised, review toggle, forget with Undo) and "say it out loud" review
   cards with a link to hear the moment.
3. **Anki thumbnails**: an option to add the video's thumbnail to the back of each card (a YouTube image URL — no
   `.apkg` or media folder needed; shown when studying online).

## v1.16 — built now (Lighter and more rewarding)
1. **Say it in review**: line cards in the library's review get a **Say it** button (`S`). It records, stops by itself
   1.3 s after you finish, marks the words that landed, scores the line, shows your pace and a recording to play back,
   and suggests the grade (60 % and up: Got it). Each try counts in the line's speaking history. The microphone,
   recognition and scoring code moved into `scripts/speak.js`, shared with the popup's practice card.
2. **Review calendar and streak**: the end of a review shows the last 20 weeks as a calendar, the current and best
   streak and the total. `reviewLog` now keeps a year of daily counts; days before that, and reviews on other
   computers, are filled in from each card's last grading (which syncs).
3. **Due count on the toolbar icon**: the service worker counts what's due (notes, words, lines; up to the daily 20)
   and shows it on the icon, re-counted on changes and every 30 minutes (`alarms`, no permission warning). A shortcut's
   flash still shows first. Off from the end of a review.
4. **Optimisations**:
   - The hide/highlight scanner skips its card walk entirely when there are no rules (YouTube changes the page
     constantly, so this ran many times a second for nothing).
   - The popup redraws the progress bar every frame only while the video plays, and stops polling when hidden.
   - Review counts read only notes, words, lines and progress (`getKeys`), not transcripts, resume points and watch
     history; sync reads key names only to find notes.
   - The voice threshold is capped at clear-speech level, so a try that's mostly talking still times correctly.

## v1.17 — built now (See it, keep it, get the gist)
1. **A frame with each note**: when you start typing a note (or bookmark with the shortcut), a 320 px JPEG of the
   video is kept in `frames:<videoId>` (local only, about 15 KB; `unlimitedStorage`, no warning). It shows under the note
   in the popup and the library and on its review card. Frames from other moments (a quote saved from elsewhere in
   the transcript) are skipped; the service worker drops a frame when its note is deleted. Off with **Save the frame**.
2. **Obsidian vault**: the library writes a page per video into a folder you pick (File System Access; the handle stays
   in IndexedDB): Obsidian properties, clickable times, clips, bookmarks, `![frame|240](frames/…)` under each note, and a
   **Words** page. It updates by itself while the library is open, skips files that didn't change, keeps whatever you
   write below the `%% OneClickYT … %%` line, leaves a page alone if that line was removed, removes untouched pages of
   videos you emptied and frames of deleted notes. Which page is which video lives in `.oneclickyt.json` in the folder.
   After a browser restart one click allows access again. Brave hides the folder API unless
   `brave://flags/#file-system-access-api` is on; the dialog says so.
3. **Key points on this computer** (`G` or ✦ in the transcript): Chrome's built-in Summarizer (Gemini Nano) reads the
   transcript chapter by chapter (or in up to 12 even parts), writes a few key points for each, and pins each point to
   the line it matches best, so it can be clicked. **Save as notes** and **Copy** (Markdown). The button only appears
   where Chrome has the model; the first run offers the one-time download with progress. Points are cached for the
   last 30 videos. Languages the model can't read fall back to English output, or say so.
4. The transcript search hides its match arrows until you type, so the placeholder fits next to the new button.

## v1.18 — built now (Anki frames, a quiz, Notion)
1. **Send to Anki** through AnkiConnect (`scripts/ankiconnect.js`): asks Anki's permission, picks a two-field note
   type ("Basic" first), makes the decks, stores each note's frame as a media file (`oneclickyt-<video>-<note>.jpg`,
   skipped when Anki has it) and shows it on the back, adds new cards in batches of 50 and updates changed ones — found
   again by an `ocyt::id::<guid>` tag. Unchanged cards aren't touched. The text file stays for Anki without the add-on.
2. **Quiz me** (`scripts/quiz.js`, popup `Q`): Chrome's Prompt API writes one multiple-choice question per part of the
   video (5 parts spread over it) with a JSON schema; answers are checked (four different choices, one right), a bad
   one gets one more try, choices are shuffled, and each question is pinned to the line it's about. Questions stream in
   while you answer the first. Keys `1`–`4` and Enter; misses show why and a jump to the moment; **Save misses** adds
   them as notes for spaced review. Cached for the last 30 videos; **Retry** reshuffles, **New quiz** writes new ones.
   Shares a card with Key points (tabs); each tab only shows where its model is available.
3. **Notion** (`scripts/notion.js`, library dialog, service worker): your own integration secret (local only) and a
   page link; makes a *YouTube notes* database there (Name, Channel, Link, Notes, Updated) and a page per video with
   the thumbnail as cover. A kept callout tops each page; below it OneClickYT's blocks (notes, ★ bookmarks, clips with
   play links) and a divider are replaced on change, so your own text below the line stays. Runs a few seconds after
   any note change, even with the library closed; one run at a time; waits out Notion's rate limit; recreates pages
   deleted in Notion; trashes pages of emptied videos only if you didn't write in them. Disconnecting forgets the
   secret but remembers the database, so connecting the same page again reuses it.
4. Optional host permissions for `127.0.0.1:8765` (AnkiConnect) and `api.notion.com`, asked on first use.

## Next
- Ideas welcome — the roadmap's list is done.

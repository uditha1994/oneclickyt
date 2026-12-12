# OneClickYT

Control any YouTube video in one click, read and search its transcript, take notes that remember the moment, quiz
yourself, and review it all later — or send it to Anki, Notion or Obsidian.

---

## ✨ Features
The popup has five tabs. The now-playing strip and seek bar (with chapter dividers, skip segments and search matches) stay on top of all of them.

### 🎛 Controls
- **Now playing**: title, channel and a smooth seek bar (click, drag or hover to preview the time)
- **Quality ladder**: pick 144p to 4K from a signal-bar picker; resolutions the video doesn't offer are greyed out
- **Playback speed**: 0.25x to 3x with a slider that snaps to presets, ± steps, presets and mouse wheel; speeds above 2x stick across videos
- **Volume boost**: up to 200% through Web Audio, with a limiter so loud boosts don't distort
- **Mini player**, **Theater mode**, **Auto HD** and **Skip ads** (experimental, with a skipped-ads counter)

### 🧰 Tools (for professionals)
- **Loop**: Off / A–B / whole video. Set A and B at the current moment; the loop region is drawn on the seek bar
- **Clips**: save the A–B range as a named clip (`C`). Clips live with your notes; click one to play it on loop,
  press **Play clips** to watch all of a video's clips back to back, or copy a link that plays only that clip
- **Capture & share**: copy the current frame straight into slides or docs, save it as PNG, or copy a link that starts at this exact moment
- **Picture**: brightness, contrast and colour for dark or washed-out recordings, plus mirror

### 📑 Contents: chapters & transcript
- **Chapters**: every chapter in one list, with the current one highlighted; click to jump, or loop a chapter in one click.
  Step through them with `,` and `.`; the current chapter shows in the now-playing strip. Chapters come from YouTube
  itself, or from timestamps in the description. **No chapters?** One click makes them from the transcript (pauses and
  topic changes), titled with each part's key words — a rough guide you can remove
- **Transcript**: the full transcript with chapter headings, following along as the video plays. Click any line to jump there
- **Search** (`/`): matches are highlighted in the text *and* marked on the seek bar, so you see where a word is said
  across the whole video; `Enter` steps through them
- **Two languages at once**: pick a second language and it appears under every line (and after every paragraph in
  reading mode) — another caption track, or YouTube's own translation into 150+ languages, Sinhala and Tamil included.
  Copying the transcript keeps both
- **Save words** (vocabulary): double-click a word in the transcript (or select it in reading mode) and press
  **Save word**; add its meaning right there if you like. Each word keeps its sentence, its translation (in
  two-language mode) and the moment in the video, and comes back in spaced review. All words are in the library's
  **Words** view
- **Shadowing practice**: the 🎤 button on a transcript line plays it 3 times at 0.75×, pausing after each so you
  can say it out loud, then puts the speed back. A practice card follows along (listen → your turn). Change the
  repeats and speed from the command palette
- **Speaking check** (opt-in, **Check** on the practice card): during your turn OneClickYT listens, then shows your
  pace against the speaker's and lets you play your try back. Where the browser has a speech service (Chrome), it also
  marks each word of the line it heard — green said, red missed — with a score. Brave has no speech service, so there
  you get your pace and the recording. The microphone is asked for once in a tab (the popup can't show Chrome's prompt),
  is on only while you practise, and nothing is saved or uploaded by OneClickYT; Chrome's own speech service may send
  the audio to Google unless it can recognise on the device
- **Speaking history**: every practised line keeps its tries and best score (the card shows "Your best so far").
  A line scored under 70 % goes into spaced review by itself; the 🕘 button on the card adds or removes any line. The
  library's **Speaking** view lists them all, and review shows them as "say it out loud" cards with a link to hear it
- **Say it in review**: on a line card in the library's review press **Say it** (or `S`) and read the line. It stops by
  itself when you finish, marks the words you got, shows your score, pace and a recording, and suggests the grade
- **Reading mode** (`R`): the transcript as calm paragraphs with chapter headings, following the video. Select any words
  and press **Save quote** to keep them as a note with their exact time range
- **Quote into notes**: one click adds a transcript line to your notes at its timestamp.
  `Shift`+click a second line to select a whole passage, then save it as one clip or copy it
- **Key points** (`G`, or ✦ next to Reading mode): Chrome's built-in AI summarises the video chapter by chapter on your
  computer — nothing is sent. Click a point to jump to it, or save them all as notes. Shown only where Chrome has its
  on-device model (Chrome 138+ on supported hardware); the first time it offers the one-time download
- **Quiz me on this video** (`Q`, or the Quiz tab next to Key points): five multiple-choice questions written on your
  computer by Chrome's built-in AI, one per part of the video. Answer with `1`–`4`; a miss shows why and jumps to the
  moment that explains it, and **Save misses** turns them into notes so spaced review brings them back
- **Export**: copy the transcript, or save it as Markdown with clickable timestamps; any caption language the video has
- **Playlist planner** (Contents → Playlist, or the popup on a playlist page): total length, what's left (minus what
  you've already watched), how long that takes at your speed, and how much to watch each day to finish by a date.
  Click any video in the list to open it

### 📝 Notes
- Each note is pinned to the moment you **start typing**, and the video can pause while you type
- Click a note's time to jump back; notes are saved per video on your device
- **A frame with each note**: a small picture of the video at the note's moment, shown under the note, in the library
  and on its review card (kept on this computer only; turn off with **Save the frame**)
- Export as **Markdown** (copy or download .md) with clickable `youtu.be/…?t=` links, ready for Notion, Obsidian or Docs
- **Export a whole video as one page**: notes, clips (with play-only-this-clip links), chapters and the transcript in a
  single Markdown file. The Obsidian format adds properties and a collapsible transcript; the plain format is ready for
  Notion. The library can save any video as a page too
- **Study packs**: share one video's notes, clips and words as a single file (Export → *Study pack*, or the
  📦 button on a video in the library). Your friend drops it onto their library page to import it
- **Anki export**: words, notes and clips as Anki flashcards (library → **Anki**, or Export → *Anki cards* for one
  video). Words show the word and its sentence in front, the meaning, translation and a link to the moment behind; notes
  hide one key word, like Quiz me; clips link to a play-only-this-clip URL. In Anki: **File → Import**, keep the note
  type on *Basic*. Cards land in `OneClickYT::Words`, `::Notes` and `::Clips` (pick another deck name if you like), and
  exporting again later updates the cards you already have instead of adding copies (Anki 2.1.54 or newer).
  Optionally adds the video's thumbnail to the back of each card (loaded from YouTube, so it shows when online)
- **Send to Anki** (with the [AnkiConnect](https://ankiweb.net/shared/info/2055492159) add-on and Anki open): the cards
  go straight in, **with the frame saved with each note** on its back. Send again any time: changed cards are updated,
  new ones added, frames Anki already has aren't sent again
- **Spaced review**: your notes and clips come back like flashcards — a day after you write them, then 3, 7, 16 and
  35 days later. Review up to 20 a day in the library (keys `1` Again, `2` Got it, `3` Done with it); the popup's
  Library button shows how many are due. **Quiz me** hides one key word in each note until you press `Space`
- **Review calendar and streak**: the end of each review shows the last 20 weeks, your streak and your best one. The
  toolbar icon shows how many cards are due today (turn it off at the end of a review)
- **Notes library**: every note from every video on one page. Search across all of them, edit in place, filter to
  bookmarks or clips, export everything as one Markdown file, and back up / restore your notes as JSON
- **Obsidian vault** (library → Obsidian): pick a folder in your vault and every video gets its own page — properties,
  clickable times, clips, bookmarks, frames — plus a Words page, kept up to date while the library is open. Write your
  own thoughts below the line at the end of a page and they stay. (Brave: turn on `brave://flags/#file-system-access-api`.)
- **Notion** (library → Notion): a *YouTube notes* database in a page you pick, with a page per video — clickable times,
  bookmarks, clips, the video's thumbnail as cover. The service worker updates it a few seconds after any note changes,
  even with the library closed. Text you write below the line on a page stays; pages of videos you empty go to Notion's
  trash unless you wrote in them. Uses your own integration secret, kept on this computer only
- **Sync** (opt-in, from the library): notes and saved words follow you to other computers signed in to the same
  Chrome profile. Changes from two computers are merged, never overwritten. Chrome allows 8 KB per video and about
  100 KB in total; videos that don't fit stay on the computer they were written on. Words get up to about half of that
  space (newest first, a few hundred words), with long sentences shortened in the synced copy only. Your spaced-review
  progress syncs too (about 12 KB, the most recently reviewed cards first), so a card you reviewed on one computer isn't
  due again on the other

### ⚡ Smart
- **Time saved**: how much time speed, silence skipping, sponsor skipping and ad skipping saved you, in total and today
- **Watch time and a daily goal**: a ring shows today's watching against your goal, with the last 7 days as bars.
  When you reach it, a gentle reminder appears in the player (or the video pauses, if you prefer), then every 30 minutes
- **Weekly report** (same sheet): your top channels and the topics you watched about this week, and how the week
  compares with the one before. Built from your own watch time, on your computer
- **Skip sponsors & filler** (opt-in): sponsor, promo, intro, outro and reminder segments from the
  [SponsorBlock](https://sponsor.ajay.app) community, with an **Undo** in the player. Only a short hash of the
  video ID is sent, and Chrome asks for permission the first time you turn it on
- **Skip silences** (opt-in): fast-forwards quiet parts of lectures and talks
- **Remember**: resume long videos where you left off (with a "Start over" button in the player), your speed per channel,
  and each video's picture settings and loop points (restored with a one-click Reset / Clear in the player)
- **Focus mode**: hide suggestions, comments, Shorts and end-screen cards — always, or only on a **schedule**
  (presets for work hours, school hours and evenings, or pick your own days and times; overnight windows work too)

Works on regular videos and **Shorts**, with a light / dark / system theme.
See [ROADMAP.md](ROADMAP.md) for the research behind these features and what's next.

### 🚫 Hide or ★ highlight on YouTube
Take unwanted content off your YouTube completely: home feed, search results, the sidebar next to a video and Shorts.
- **Hide a channel, a topic or a single video.** Hover any video and click the ⊘ button on its thumbnail:
  hide the channel everywhere, just that video, or pick words from its title (e.g. *prank*, *reaction*) to hide every
  video about them. Every action has an **Undo**
- **Manage everything** from the ⊘ button at the top of the popup: type a word or phrase, an `@handle`, or paste a
  channel or video link. Each rule shows how many videos it has hidden, and the popup shows how many were hidden today
  and on the current page. One click hides the channel you're watching
- **Hide suggestions by length or age** on Home and next to videos: e.g. nothing under 1 minute, nothing older than a year
  (search results are left alone, so you can still find old videos on purpose)
- **★ Highlight instead of hiding**: words or `@channels` you care about get a yellow ring and a label on the
  thumbnail, everywhere you browse. Add them from the ★ option in the popup, or "Highlight this channel" in the ⊘ menu
- **Hide videos you've watched** (or half-watched) from suggestions — from YouTube's red progress bar when you're signed in,
  and from OneClickYT's own record of what you've played in this browser
- **Comments too**: the same words hide comments, and an `@channel` rule hides that person's comments
- **Peek** outlines what's hidden on the page without changing any rules; **pause** turns hiding off for a while
- Words match whole words in any language, so *AI* doesn't hide "tr**ai**ning". Rules sync to your other computers
  through Chrome. Channel pages and playlists you open yourself are never filtered

### 🪟 Side panel
Open OneClickYT in Chrome's side panel (button at the top of the popup). It stays open next to the video, follows the
tab you switch to, and gives the transcript and notes the full height of the window.

### ⌨️ Popup shortcuts
Press `?` in the popup to see them all, or **`Ctrl`/`⌘`+`K` for the command palette**: type what you want
("speed 1.5", "loop", "export", a chapter's name…) and press Enter. Everything in OneClickYT is reachable from the
keyboard this way, in the popup and in the side panel.

| Key | Action |
|-----|--------|
| `K` / `Space` | Play / pause |
| `J` / `L` | Back / forward 10 seconds |
| `[` / `]` | Slower / faster (0.25x) |
| `M` | Mute / unmute |
| `A` / `B` | Set loop start / end |
| `C` | Save A–B as a clip |
| `S` | Copy the current frame |
| `,` / `.` | Previous / next chapter |
| `N` | New note |
| `Ctrl`/`⌘`+`K` | Command palette |
| `/` | Search the transcript |
| `R` | Reading mode |
| `G` | Key points (where Chrome has its built-in AI) |
| `Q` | Quiz me on this video (same) |
| `Shift`+click | Select transcript lines |
| `T` / `I` | Theater mode / mini player |

### 🌐 Shortcuts anywhere in Chrome
These work without opening the popup, even while you're in another tab (say, writing notes in Notion): they go to the
YouTube tab you used last, with a short confirmation in the player and on the toolbar icon.

| Default | Action |
|---------|--------|
| `Alt+Shift+K` | Play / pause |
| `Alt+Shift+J` | Back 10 seconds |
| `Alt+Shift+B` | Bookmark this moment (saved to your notes, with the chapter name) |
| `Alt+Shift+Y` | Open OneClickYT |

Forward 10 seconds, faster / slower and next / previous chapter can be given keys at `chrome://extensions/shortcuts`
(or right-click the toolbar icon → *Keyboard shortcuts…*).

---

## 🖥️ Screenshots
| Controls | Transcript and key points |
|----------|---------------------------|
| <img src="store/screenshots/1.png" width="420"> | <img src="store/screenshots/2.png" width="420"> |
| **Quiz** | **Notes with frames** |
| <img src="store/screenshots/3.png" width="420"> | <img src="store/screenshots/4.png" width="420"> |

---

## 🛠 Installation
### Chrome/Edge/Brave
1. Download this repo
2. Go to `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select the extension folder

---

## 🏗 Project Structure
```
manifest.json          Extension manifest (MV3, Chrome 123+) with the global shortcuts
popup.html             Popup markup with an inline SVG icon sprite
library.html           Notes library page
styles/tokens.css      Theme tokens (light-dark()), shared by the popup and the library
styles/popup.css       Popup component styles
styles/library.css     Notes library styles
styles/animations.css  Entrance and state animations, reduced-motion support
scripts/popup.js       Popup controller: polls tab state, sends commands, transcript and notes
scripts/library.js     Notes library: search, edit, export, backup and restore
scripts/content.js     Isolated content script: message router, volume boost, skipping, memory, shortcuts
scripts/page-bridge.js MAIN-world script that talks to YouTube's player API (chapters, transcripts)
scripts/background.js  Service worker: menus, SponsorBlock lookups, global shortcuts, sync, due count on the icon
scripts/schedule.js    Focus schedule logic, shared by the content script and the popup
scripts/review.js      Spaced review schedule, Quiz me word, review calendar and streak (library, popup, worker)
scripts/speak.js       Speaking check: microphone, recognition, word scoring and voice timing (popup and library)
scripts/keypoints.js   Key points with Chrome's built-in Summarizer: sections, parsing, pinning points to lines
scripts/vault.js       Obsidian vault pages: Markdown, frames, keeping your own text, the folder handle
scripts/quiz.js        Quiz questions with Chrome's Prompt API: one per part, checked, shuffled, pinned to a line
scripts/notion.js      Notion sync: the database, a page per video, replacing only OneClickYT's own blocks
scripts/ankiconnect.js Send cards and frames straight into Anki through the AnkiConnect add-on
scripts/anki.js        Anki export (tab-separated, with Anki's file headers), shared by the library and the popup
mic.html, scripts/mic.js  One-time microphone permission page for the speaking check
```

### Previewing the popup UI
Open `popup.html` from a local web server (for example `python3 -m http.server`) to see the UI with mock data.
Add `?state=idle` to preview the "no video" screen, `?state=nohome` for a YouTube page without a video,
`?state=nochapters` or `?state=notranscript` for videos without them. `library.html` opens with sample notes the same way.

---

## ❓ FAQ
### I updated OneClickYT but the new features don't show up
Chrome keeps the old version running in YouTube tabs that were already open. Reload the extension at
`chrome://extensions` (or `brave://extensions`), then reload your YouTube tabs once. The popup notices an old tab and
offers a **Reload this tab** button.

### The transcript won't load
- While an ad plays, the popup waits and loads the transcript as soon as the ad ends.
- OneClickYT reads YouTube's own transcript panel (out of sight, then closes it), which keeps working when YouTube's
  caption requests come back empty. Other languages and the second language use the captions when YouTube allows it.
- Videos without any captions have no transcript; the popup says so.
- If it still can't load, the popup shows what it tried and a **Copy details** button — please include that text in a
  bug report.

### The speaking check says "Didn't hear you"
Open the microphone page again (it opens by itself when the permission is missing) and check the level moves when you
speak. On a Mac, also allow your browser under System Settings → Privacy & Security → Microphone.

### Send to Anki says "Anki isn't answering"
Anki has to be open, with the AnkiConnect add-on: in Anki, **Tools → Add-ons → Get Add-ons…**, code `2055492159`, then
restart Anki. The first time, Anki asks whether to let OneClickYT in — choose **Yes**.

### Notion says it can't see the page
Notion integrations only see pages shared with them. Open the page in Notion, choose **•••** → **Connections**, add
your integration, then connect again. The database is made inside that page.

### There's no Key points or Quiz button
Both use the AI model built into Chrome (Gemini Nano), which needs Chrome 138 or newer on a computer that can run it.
Brave and other browsers don't have it, so the buttons stay hidden there.

### Why isn't quality changing?
Only resolutions the current video offers can be picked; the rest are greyed out.
If the tab was open before you installed the extension, reload it once.

### How to skip ads?
Turn on the **Skip ads** tile in the popup (experimental).

---

## 🔒 Privacy
OneClickYT has no server, no account and no analytics. Your notes stay in your browser; anything that leaves it
(Sync, SponsorBlock, Anki, Notion, your Obsidian folder) is something you turn on. See [PRIVACY.md](PRIVACY.md).
Publishing a new version: [RELEASE.md](RELEASE.md).

## 🤝 Contributing
1. Fork the repo
2. Create a branch (`git checkout -b feature/xyz`)
3. Commit changes (`git commit -m 'Add feature'`)
4. Push (`git push origin feature/xyz`)
5. Open a PR

---

## 📜 License
MIT © [Uditha Landekumbura](https://github.com/uditha1994)

---

⭐ **Star this repo if you find it useful!** ⭐

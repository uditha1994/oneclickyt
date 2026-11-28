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
| Transcript search & export | YTubeTranscript, TubeNotes | Later (fragile: caption URLs now need player-generated params) |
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

## Next
- **Transcript panel**: search the transcript and jump, export with timestamps. Needs to read
  the caption URL the player itself requests, since bare caption URLs now come back empty.
- **Global keyboard commands** via `chrome.commands`, so shortcuts work without opening the popup.
- **Notes library**: all notes across videos in one searchable page, export everything at once.
- **Per-video playback memory** for filters and loop points.

## Later
- AI summaries, sync notes to Notion/Obsidian, playlist duration calculator.

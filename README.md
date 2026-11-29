# YouTube Enhancer 🎥

A browser extension to **control YouTube video quality, speed, and more with one click**!

---

## ✨ Features
The popup has five tabs. The now-playing strip and seek bar (with chapter dividers and skip segments) stay on top of all of them.

### 🎛 Controls
- **Now playing**: title, channel and a smooth seek bar (click, drag or hover to preview the time)
- **Quality ladder**: pick 144p to 4K from a signal-bar picker; resolutions the video doesn't offer are greyed out
- **Playback speed**: 0.25x to 3x with a slider that snaps to presets, ± steps, presets and mouse wheel; speeds above 2x stick across videos
- **Volume boost**: up to 200% through Web Audio, with a limiter so loud boosts don't distort
- **Mini player**, **Theater mode**, **Auto HD** and **Skip ads** (experimental, with a skipped-ads counter)

### 🧰 Tools (for professionals)
- **Loop**: Off / A–B / whole video. Set A and B at the current moment; the loop region is drawn on the seek bar
- **Capture & share**: copy the current frame straight into slides or docs, save it as PNG, or copy a link that starts at this exact moment
- **Picture**: brightness, contrast and colour for dark or washed-out recordings, plus mirror

### 📑 Chapters
- Every chapter in one list, with the current one highlighted; click to jump, or loop a chapter in one click
- Step through chapters with `,` and `.`; the current chapter shows in the now-playing strip
- Chapters come from YouTube itself, or from timestamps in the description

### 📝 Notes
- Each note is pinned to the moment you **start typing**, and the video can pause while you type
- Click a note's time to jump back; notes are saved per video on your device
- Export as **Markdown** (copy or download .md) with clickable `youtu.be/…?t=` links, ready for Notion, Obsidian or Docs

### ⚡ Smart
- **Time saved**: how much time speed, silence skipping, sponsor skipping and ad skipping saved you, in total and today
- **Skip sponsors & filler** (opt-in): sponsor, promo, intro, outro and reminder segments from the
  [SponsorBlock](https://sponsor.ajay.app) community, with an **Undo** in the player. Only a short hash of the
  video ID is sent, and Chrome asks for permission the first time you turn it on
- **Skip silences** (opt-in): fast-forwards quiet parts of lectures and talks
- **Smart memory**: resume long videos where you left off (with a "Start over" button in the player), and remember your speed per channel
- **Focus mode**: hide suggestions, comments, Shorts and end-screen cards

Works on regular videos and **Shorts**, with a light / dark / system theme.
See [ROADMAP.md](ROADMAP.md) for the research behind these features and what's next.

### ⌨️ Popup shortcuts
Press `?` in the popup to see them all.

| Key | Action |
|-----|--------|
| `K` / `Space` | Play / pause |
| `J` / `L` | Back / forward 10 seconds |
| `[` / `]` | Slower / faster (0.25x) |
| `M` | Mute / unmute |
| `A` / `B` | Set loop start / end |
| `S` | Copy the current frame |
| `,` / `.` | Previous / next chapter |
| `N` | New note |
| `T` / `I` | Theater mode / mini player |

---

## 🖥️ Screenshots
| Popup UI | Speed Control |
|----------|---------------|
| <img src="screenshots/popup.png" width="300"> | <img src="screenshots/extra.png" width="300"> |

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
manifest.json          Extension manifest (MV3, Chrome 123+)
popup.html             Popup markup with an inline SVG icon sprite
styles/popup.css       Theme tokens (light-dark()) and component styles
styles/animations.css  Entrance and state animations, reduced-motion support
scripts/popup.js       Popup controller: polls tab state, sends commands
scripts/content.js     Isolated content script: message router, volume boost, skip ads, auto HD
scripts/page-bridge.js MAIN-world script that talks to YouTube's player API
scripts/background.js  Service worker: right-click Picture-in-Picture
```

### Previewing the popup UI
Open `popup.html` from a local web server (for example `python3 -m http.server`) to see the UI with mock data.
Add `?state=idle` to preview the "no video" screen, or `?state=nohome` for a YouTube page without a video.

---

## ❓ FAQ
### Why isn't quality changing?
Only resolutions the current video offers can be picked; the rest are greyed out.
If the tab was open before you installed the extension, reload it once.

### How to skip ads?
Turn on the **Skip ads** tile in the popup (experimental).

---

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

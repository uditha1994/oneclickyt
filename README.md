# YouTube Enhancer 🎥

A browser extension to **control YouTube video quality, speed, and more with one click**!

---

## ✨ Features
- **Now playing**: title, channel and a smooth seek bar (click, drag or hover to preview the time)
- **Quality ladder**: pick 144p to 4K from a signal-bar picker; resolutions the video doesn't offer are greyed out
- **Playback speed**: 0.25x to 3x with a slider that snaps to presets, ± steps, presets and mouse wheel; speeds above 2x stick across videos
- **Volume boost**: up to 200% through Web Audio, with a limiter so loud boosts don't distort
- **Mini player** (Picture-in-Picture), also from the right-click menu on YouTube
- **Theater mode**, **Auto HD** (best quality once per video, never overriding a quality you picked) and **Skip ads** (experimental, with a skipped-ads counter)
- Works on regular videos and **Shorts**
- **Light / dark / system theme**
- Click the speed or volume readout to reset it

### ⌨️ Popup shortcuts
| Key | Action |
|-----|--------|
| `K` / `Space` | Play / pause |
| `J` / `L` | Back / forward 10 seconds |
| `[` / `]` | Slower / faster (0.25x) |
| `M` | Mute / unmute |
| `T` | Theater mode |
| `I` | Mini player |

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

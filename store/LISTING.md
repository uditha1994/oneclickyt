# Publishing OneClickYT on the Chrome Web Store

This is the plan and everything to paste into the Developer Dashboard. All images are in this folder. To make them
again, run `node store/make-images.mjs`; it needs Chrome or Brave.

## The plan at a glance
| # | Step | Who | Time |
|---|---|---|---|
| 1 | Merge the **store/listing** branch: the new icon and logo, the store images, this file | You | 5 min |
| 2 | Do the hand check in [RELEASE.md](../RELEASE.md) in Chrome, with your own Anki and Notion | You | 10–15 min |
| 3 | Build the package: `./scripts/package.sh` → `dist/oneclickyt-1.18.0.zip` | You | 1 min |
| 4 | Register as a Chrome Web Store developer (one-time fee) | You | 10 min |
| 5 | Upload the zip, fill in the **Store listing** tab (section B) | You | 15 min |
| 6 | Fill in the **Privacy** tab (section C) and **Distribution** (section D) | You | 10 min |
| 7 | Submit for review; most reviews take a few days | Google | 1–7 days |
| 8 | After approval: update the README links, announce it, watch reviews (section F) | You | — |

---

## A. Before you submit: required changes (done in this branch)
1. **A new icon.** The old icon was a red rounded rectangle with a white play triangle, which is close to YouTube's
   logo. The store's impersonation policy and YouTube's brand rules don't allow that, and it's a common reason for
   rejection. The new mark is a note card with a play triangle in a warm orange square:
   - `assets/icon16.png`, `assets/icon48.png` and `assets/icon128.png`;
   - the 128 version keeps Chrome's 16 px transparent margin around the 96 px artwork;
   - the logo inside the popup and the library changed to match.
2. **The store images use made-up videos.** No real creators' titles, thumbnails or channel names appear, and the
   YouTube logo doesn't either.
3. **The summary.** The manifest `description` is the store summary (132 characters at most). It's updated below.

**Checked and fine:**
- Every permission in the manifest is used.
- There's no remote code: no `eval`, no `new Function`, no scripts loaded from the web.
- The code is readable, not minified.

---

## B. Store listing tab

**Name** (from the manifest): `OneClickYT`

**Summary** (manifest `description`, 110 characters):
```
YouTube controls, transcripts, notes with frames, quizzes and spaced review — for people who learn from video.
```

**Category:** Education &nbsp;·&nbsp; **Language:** English

**Description** (plain text; paste as is):
```
OneClickYT turns any YouTube video into something you can study. Control it in one click, read and search the transcript, take notes that remember the exact moment, check yourself with a quiz, and review it all later — or send it to Anki, Notion or Obsidian.

CONTROL ANY VIDEO IN ONE CLICK
• Speed from 0.25× to 3×, quality, volume boost, theater mode and picture-in-picture
• A–B loop for any part of a video, and clips you can replay
• Skip sponsor segments (SponsorBlock), silence and intros
• Keyboard shortcuts in the popup, plus shortcuts that work anywhere in Chrome
• A command palette (Ctrl/⌘+K) — every action by name

READ THE VIDEO
• A searchable transcript in any caption language the video has; click a line to jump there
• Two languages side by side, and a calm reading mode with chapter headings
• Key points, chapter by chapter, written on your computer by Chrome's built-in AI — nothing is sent anywhere
• Copy or save the transcript as Markdown with clickable timestamps

NOTES THAT REMEMBER THE MOMENT
• Each note is pinned to the second you start typing, and the video can pause while you type
• A small picture of the frame is saved with every note
• Bookmarks and clips, and a library with every note from every video, searchable in one place
• Export a whole video as one Markdown page: notes, clips, chapters and transcript

CHECK WHAT YOU LEARNED
• Quiz me: five questions about the video, written on your computer by Chrome's built-in AI. Miss one and jump to the part that explains it
• Spaced review: your notes come back like flashcards, with a calendar and a streak
• Save words with their sentence and meaning, and practise saying lines out loud

TAKE IT ANYWHERE
• Send to Anki — cards with their frames, through the AnkiConnect add-on; sending again updates them
• Notion — a database with a page per video, kept up to date as you add notes
• Obsidian — a Markdown page per video in your vault, frames included
• Sync your notes and words to your other computers through your browser's own sync

PRIVATE BY DESIGN
OneClickYT has no server, no account and no analytics. Your notes stay in your browser. Anything that leaves it — sync, SponsorBlock, Anki, Notion, your Obsidian folder — is something you turn on. Privacy policy: https://github.com/uditha1994/oneclickyt/blob/main/PRIVACY.md

NOTES
• Key points and Quiz need Chrome 138 or newer on a computer that can run Chrome's built-in AI model (Gemini Nano). The rest works in any Chromium browser.
• OneClickYT is an independent project and is not affiliated with, endorsed by or sponsored by YouTube or Google.

Open source: https://github.com/uditha1994/oneclickyt
```

**Images** (upload in this order):
| File | Size | What it shows |
|---|---|---|
| `store/screenshots/1.png` | 1280×800 | Controls: "Every YouTube control, one click away" |
| `store/screenshots/2.png` | 1280×800 | Transcript and on-device key points |
| `store/screenshots/3.png` | 1280×800 | The quiz, with a right and a wrong answer |
| `store/screenshots/4.png` | 1280×800 | Notes with frames |
| `store/screenshots/5.png` | 1280×800 | The library: review, Anki, Notion, Obsidian |
| `store/promo-small.png` | 440×280 | Small promo tile (search and category pages) |
| `store/promo-marquee.png` | 1400×560 | Marquee (only used if the store features it) |
| `assets/icon128.png` | 128×128 | Store icon |

**Links**
- Homepage URL: `https://github.com/uditha1994/oneclickyt`
- Support URL: `https://github.com/uditha1994/oneclickyt/issues`

**Optional:** a 30–60 second YouTube video, unlisted is fine: open the popup → take a note → key points → quiz →
library → Send to Anki. Videos raise conversion, but you can add one later.

---

## C. Privacy tab

**Single purpose** (paste):
```
OneClickYT helps people watch and learn from YouTube videos. On the YouTube video you're watching, it gives one-click playback controls and adds a transcript, timestamped notes, review and export of those notes.
```

**Permission justifications** (one field each):
| Permission | Justification to paste |
|---|---|
| `storage` | Saves the user's notes, saved words, review progress and settings in the browser. |
| `unlimitedStorage` | Each note can keep a small picture of the video frame; this lets a large notes library grow past the 10 MB local limit. |
| `activeTab` | Lets the popup read and control the YouTube video in the tab the user is looking at when they click the toolbar button. |
| `scripting` | Starts OneClickYT's controls in YouTube tabs that were already open before the extension was installed, so the user doesn't have to reload them; also starts picture-in-picture on the video from the right-click menu and the popup. |
| `alarms` | Updates the number of notes due for review on the toolbar icon every 30 minutes. |
| `contextMenus` | Adds "Picture-in-Picture" to the right-click menu on YouTube, and "Notes library" and keyboard shortcuts to the toolbar button's menu. |
| `sidePanel` | Lets the user open the same controls, transcript and notes in Chrome's side panel next to the video. |
| Host: `*://*.youtube.com/*` (content scripts) | Adds the controls, reads the transcript and captures note frames on YouTube video pages. It runs only on YouTube. |
| Optional host: `https://sponsor.ajay.app/*` | Asked only when the user turns on sponsor skipping: looks up community-submitted sponsor segments. It sends only a 4-character hash prefix of the video id. |
| Optional host: `http://127.0.0.1:8765/*` | Asked only when the user clicks "Send to Anki": talks to the AnkiConnect add-on running on the user's own computer. |
| Optional host: `https://api.notion.com/*` | Asked only when the user connects Notion: writes their notes to the Notion page they chose, using their own integration secret. |

**Are you using remote code?** No.

**Data usage**: tick these. They're handled to provide features the user turns on, and most never leave the browser:
- [x] **Website content**: video titles, transcripts and the user's notes about them.
- [x] **Web history**: which YouTube videos were watched, kept locally for "hide watched videos" and watch-time
      stats.
- [x] **Authentication information**: the Notion integration secret the user pastes in. It's stored locally and sent
      only to Notion.
- [ ] Personally identifiable info, health, financial, personal communications, location, user activity: not
      collected.

Then tick all three certifications:
- not sold to third parties;
- not used or transferred for purposes unrelated to the single purpose;
- not used to determine creditworthiness or for lending.

**Privacy policy URL:** `https://github.com/uditha1994/oneclickyt/blob/main/PRIVACY.md`

---

## D. Distribution tab
- **Visibility:** Public. Pick *Unlisted* for a quiet first week, where only people with the link can install it.
- **Regions:** All regions.
- **Price:** Free.
- **Trader status (EU):** choose *non-trader* if this is a personal, non-commercial project. Choose *trader* and give
  business contact details if you sell or plan to sell something related to it.

---

## E. Developer account (one time)
1. Go to the Chrome Web Store Developer Dashboard (`chrome.google.com/webstore/devconsole`) and sign in with the Google
   account that will own the extension.
2. Turn on **2-Step Verification** for that account. The dashboard requires it.
3. Pay the one-time registration fee (US$5 so far; the dashboard shows the current amount) and accept the developer
   agreement.
4. Set the **publisher name**, for example *OneClickYT* or your name, and verify the **contact email**.
   Reviewers write to that email.

---

## F. Review, launch and after

**Things that most often get extensions rejected, and where OneClickYT stands:**
- *Impersonation / brand*: fixed. New icon, made-up videos in the images, and a "not affiliated" line in the description.
- *Unused permissions*: none.
- *Unclear single purpose*: the single purpose statement ties every feature to learning from YouTube videos.
- *Missing privacy disclosures*: PRIVACY.md, plus the data-usage answers above.
- *Remote code*: none.

**If it's rejected:** the email names the policy. Fix the issue, raise the version (`1.18.1`), rebuild the zip, upload
it, and reply in the dashboard explaining what changed.

**After approval:**
- Add the store link to the README.
- Check that the README shows the new screenshots (it already uses `store/screenshots/`).
- Tag the release.
- Reply to early reviews within a day or two. Answered reviews build trust in the listing.
- Watch the dashboard for crash reports and user counts.

**For each update:**
- Bump the `version` in `manifest.json`.
- Build with `./scripts/package.sh`.
- Upload the zip in the dashboard's **Package** tab.
- Submit. Updates go through review as well, usually faster.

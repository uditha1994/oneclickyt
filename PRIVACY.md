# OneClickYT privacy policy

*Last updated: December 12, 2026 · version 1.18.0*

OneClickYT has no server and no account, and it collects no analytics. It doesn't sell or share your data, and it
doesn't track you. Your notes, saved words, review progress, clips, frames and settings are stored in your browser.
Nothing leaves your browser except in the cases listed below, and every one of them is something you turn on.

## What stays on your computer
- **Notes, bookmarks, clips, saved words, review progress, speaking scores, watch-time stats and settings** are kept in
  your browser's extension storage (`chrome.storage`).
- **Frames**: the picture saved with a note. Frames are kept locally only and are never synced.
- **Transcripts** are read from the YouTube page you're watching. They're cached locally for a short time.
- **Key points and quiz questions** are written by Chrome's built-in AI model (Gemini Nano). The model runs on your
  computer, and the transcript isn't sent anywhere. Results are cached locally for your last 30 videos.

## What leaves your computer, and only when you turn it on
| Feature | Where it goes | What is sent |
|---|---|---|
| **Sync** (library → Sync) | Your browser's own sync (`chrome.storage.sync`), to the Google account you're signed in to the browser with | Your notes, saved words and review progress. Frames, tokens and caches are never synced |
| **SponsorBlock skipping** | `sponsor.ajay.app` | The first 4 characters of a SHA-256 hash of the video id, so the service can't tell which video you're watching, plus the categories you chose |
| **Speaking check** (Say it, Shadow) | Your browser's speech recognition service (in Chrome, Google's) | Your voice while you practise a line. Brave has no such service; there only your pace is measured, on your computer |
| **Send to Anki** | The AnkiConnect add-on on your own computer (`127.0.0.1:8765`) | The cards you choose to export, with their frames |
| **Notion** | `api.notion.com`, with your own integration secret | Each video's title, channel, link, notes, bookmarks and clips, written to the Notion page you pick |
| **Obsidian vault** | A folder on your computer that you pick | The same pages, written as Markdown files |

Thumbnails in the library, the review cards and the Notion page covers are loaded from YouTube's image server
(`i.ytimg.com`), just as YouTube itself loads them.

## Secrets
Your Notion integration secret is kept in `chrome.storage.local` on this computer. It's never synced and is sent only
to `api.notion.com`. **Disconnect** in the Notion dialog deletes it.

## Permissions and why OneClickYT asks for them
- **storage, unlimitedStorage**: keep your notes and frames, without the 10 MB limit.
- **activeTab, scripting**: control the YouTube video you're watching from the popup.
- **alarms**: show the number of reviews due on the toolbar icon.
- **contextMenus**: the right-click menu items.
- **sidePanel**: the side panel.
- **YouTube pages** (content scripts on `*.youtube.com`): add the controls, transcript and notes.
- **Optional, each asked for the first time you use it**: `sponsor.ajay.app` (SponsorBlock), `127.0.0.1:8765`
  (AnkiConnect), `api.notion.com` (Notion).

## Deleting your data
- To delete one note, a word or a video's notes, use the library.
- To delete everything, remove the extension. That deletes all of its local data.
- Synced copies are removed when you turn off Sync and clear your browser's synced data.
- Pages already written to Notion or to your Obsidian folder stay there until you delete them.

## Contact
Questions: open an issue at https://github.com/uditha1994/oneclickyt/issues.

# Release checklist

Steps for publishing a version to the Chrome Web Store. The current version is **1.18.0**.

## 1. Build the package
```bash
./scripts/package.sh
```
This makes `dist/oneclickyt-<version>.zip`. It contains only what the extension needs: the manifest, the pages,
`scripts/`, `styles/` and `assets/`.

## 2. Check it by hand in Chrome (about 10 minutes)
Load the unzipped folder at `chrome://extensions` (Developer mode → **Load unpacked**). Then go through these:

**On a YouTube video**
- [ ] The popup opens and shows the video, the controls, chapters and the transcript.
- [ ] Type a note in the popup. The note shows a **frame**, the picture of that moment.
- [ ] **Key points** (`G`): the first time, it offers the model download. Then the points appear, and clicking one jumps
      to that moment. *Needs Chrome 138+ on hardware that can run Gemini Nano.*
- [ ] **Quiz** (`Q`): 5 questions. Answer with `1`–`4`. A miss shows **Watch**. **Save misses** adds them as notes.

**In the library** (right-click the toolbar icon → Notes library)
- [ ] The frames show under their notes and on review cards.
- [ ] **Anki → Send to Anki**, with Anki open and AnkiConnect (`2055492159`) installed:
  - Anki asks to let OneClickYT in.
  - The cards appear in `OneClickYT::Notes`, `::Clips` and `::Words`, with frames.
  - Sending again reports nothing changed.
- [ ] **Notion**:
  - Create an integration at notion.so/profile/integrations.
  - Add it to a page: **•••** → **Connections**.
  - Paste the secret and the page link.
  - The *YouTube notes* database and video pages appear.
  - Close the library and add a note in the popup. The page updates within about 10 seconds.
- [ ] **Obsidian**:
  - Choose a folder in your vault. The pages and `frames/` appear.
  - Write something below the line on a page, then add a note. Your text stays.
- [ ] **Review**: the cards, the calendar and streak, and the count on the toolbar icon.

**Brave**
- [ ] Key points and Quiz are hidden.
- [ ] Obsidian explains the `brave://flags/#file-system-access-api` flag.
- [ ] Everything else works.

## 3. Publish
- [ ] Upload the zip in the Chrome Web Store Developer Dashboard.
- [ ] **Privacy practices**:
  - link the privacy policy: `https://github.com/uditha1994/oneclickyt/blob/main/PRIVACY.md`;
  - declare that the extension handles user-provided content (notes) and doesn't sell or transfer it.
- [ ] **Permission justifications**: use the "Permissions" section of [PRIVACY.md](PRIVACY.md).
- [ ] Add the images from `store/` (see store/LISTING.md).
- [ ] Tag the release: `git tag -a v<version> -m "OneClickYT <version>" && git push origin v<version>`.

# Shared handoff log

Read `AGENTS.md` first. Append a dated entry after each session. Keep this file free of credentials.
See `docs/PROJECT_HISTORY.md` for earlier product and rollout decisions.

## 2027-01-01 — Collaboration baseline

### State

- Production is `main` commit `8523ef8`. It includes automatic reading and audiobook sessions, a Journal Sessions overview, and a compact book popup with Complete details inside Edit. Manual sessions remain while automatic sessions are evaluated. The prior production commit was `b9e2b1e`.
- Hosted dev at `https://dev.inkandwhiskers.pages.dev/` has the new audiobook player and the latest timer adjustment. The latest direct Pages deploy in this session was `1ecebdd7.inkandwhiskers.pages.dev`, deployed to the `dev` alias. Production has **not** received the audiobook changes.
- `collab/audiobook-player` is a clean branch based on `main` containing the audiobook files copied from the tested dev checkout. The development checkout `work/react-dev-deploy` is still on older `dev` commit `7983334` with many uncommitted changes from prior work. Do not commit or reset it wholesale.
- The collaboration baseline was pushed as `6ab4884`. A separate `work/react-claude` worktree on `claude/mobile-timers` is prepared for Claude Code. Codex uses `work/react-collab`.
- The collaboration branch currently has a production-targeted `preview/config.js` inherited from `main`. Before any dev deployment from this branch, switch to a dev-targeted configuration through the established local deployment workflow. Never publish a production-targeted build as dev by accident.

### Decisions and work

- Added a dedicated audiobook player, with custom playback controls, speed, sleep timer, bookmarks, chapters when metadata exists, and a single-track fallback. Back is 10 seconds; forward is 30 seconds.
- Added `music-metadata` to parse chapter markers from local audio. A three-chapter synthetic M4B was tested in the signed-in dev reader. MP3 chapter parsing was checked locally. A WAV with no chapter metadata showed Track.
- Added a cover-driven background gradient. It samples the displayed cover where browser security permits, darkens selected colors, and fades to near black. A synthetic orange/cream/black SVG cover is in `preview/assets/audio-palette-test.svg` for repeatable dev review.
- Added three timer positions below the scrubber. Left is elapsed, center is fixed-width elapsed/total (`hh:mm:ss/hh:mm:ss`), right is remaining. The left timer was explicitly returned to the left edge after user feedback.
- Previous work added Reader hierarchy and book requests, a Friends rebuild with profile photos, and automatic session tracking. These are in production as described above; do not redo them for the audiobook branch.

### Validation and known limits

- `npm ci`, `npm run build`, and `git diff --check` passed for this collaboration branch. The current bundle is generated from its source.
- The hosted dev player was checked in a visible browser with the synthetic M4B. The background sampled the orange/cream cover and the timer row rendered as `0:33 | 00:00:33/00:00:45 | −0:11`.
- Cover sampling can be blocked for external covers without CORS; the dark default palette remains. Long durations and narrow mobile widths still need a focused check.
- The signed-in dev test account has an `Automatic Audiobook Fixture 2027` book linked to WAV and M4B local files, with the synthetic cover URL. Leave the reserved `Reader UI Test 2026` book untouched. Local files in a browser's IndexedDB are specific to that browser origin/profile.

### Next actions

1. Review the collaboration branch diff and the app at the hosted dev alias. Confirm it matches the intended player behavior.
2. Divide new work by file or task between Codex and Claude Code, using separate worktrees and task branches. See `docs/CLAUDE_START_PROMPT.md`.
3. Before release, test long durations and narrow mobile layouts, then get explicit approval for production deployment.

## 2027-01-02 — Narrow mobile timer review (Claude Code, `claude/mobile-timers`)

### Findings

- Ran the built player locally with the dev config, signed out, using a synthetic 12:34:56 silent WAV. In desktop Chromium, elapsed stayed at the left edge, elapsed/total centered, and remaining at the right edge at 320 px and wider.
- The page-wide `overflow-wrap:anywhere` allowed a side timer to wrap onto two lines when space ran out (reproduced at 320 px with Verdana as a wide-font stand-in and a 100-hour value). "Bookmarks" was also cut off at 320 px.

### Change

- `preview/reader.css`: timers no longer wrap and keep at least a 6 px gap. At 340 px and narrower, side padding is 16 px, timer text is 12/11 px, and the tool buttons have no side padding.
- `preview/index.html`: stylesheet version is now `audio-total-3`.
- `preview/language.js`: added the missing Spanish label for Speed ("Velocidad").

### Checks and limits

- `npm ci`, `npm run build`, and `git diff --check` passed. The generated bundle did not change.
- Measured at 280, 320, 341, 360, and 390 px in the app font and in Verdana. Timers stayed on one line without overlap. At 280 px, "Bookmarks" is still shortened, and a 100-hour value in Verdana overflows.
- Not tested on a physical iPhone or Android phone. Production unchanged.
- Deployed to the `dev` alias as `e0c9202b.inkandwhiskers.pages.dev`. The build was a copy of `work/react-dev-deploy` (which matched live dev) plus only the `reader.css`, `language.js`, and stylesheet-version changes from `39109ba`. `work/react-dev-deploy` itself was not edited, so carry these changes over before deploying from it again or the fix will be lost on dev.

### Reload returns to the open book

- Reloading with the player (or an ebook) open dropped back to the shelf. `preview/reader.js` now remembers the open book in `sessionStorage` (per tab and account), reopens it on load, and forgets it on close. Audio returns paused at the saved position.
- Checked locally, signed out, with a synthetic WAV: reload kept the player at 5:21; after closing, reload stayed on the shelf. Deployed to the `dev` alias as `2467e66e.inkandwhiskers.pages.dev`; signed-in reload kept the player there. Ebook not checked. `work/react-dev-deploy` also lacks this `preview/reader.js` change. Production unchanged.

### Loading mark on startup

- A reload showed a blank purple page while sign-in and the library loaded. `preview/style.css` now shows a small spinner while `main` is empty. Deployed to the `dev` alias only; startup speed is unchanged. `work/react-dev-deploy` also lacks this change. Production unchanged.

### iPhone 15 Plus test findings (owner screenshots)

- Player wider than the screen with a long title: `#readerPane` now has a `minmax(0,1fr)` column.
- No covers on imported audiobooks: `book-covers.js` now reads embedded art from MP3/M4B/M4A (`IWReader.audioArtwork`) and renders page 1 for PDFs. No re-import needed.
- Lock screen showed the page title: `reader.jsx` now sets Media Session title, author, artwork and play/skip/seek handlers.
- Checked locally on a build layered on current dev, at 430x932 with a synthetic long-title M4B and a PDF: overflow reproduced (493 px) and fixed (430 px). Lock screen needs the real iPhone. Deployed to the `dev` alias as `be133b86.inkandwhiskers.pages.dev`; production unchanged. `work/react-dev-deploy` also lacks these changes.
- Open: a chapter title showed as `Cr?ditos iniciales`, not investigated.

- Second round of phone feedback: the scrubber and side timers now cover the current chapter, the browser strip takes the player's top colour, and forward skips 10 seconds (on screen and lock screen). Deployed to the `dev` alias as `e772e88b.inkandwhiskers.pages.dev`; production unchanged. The top strip still needs checking on the iPhone.
- The iPhone still showed the default purple strip after the theme-color change. The player now also overrides `--paper` on the page root and adds a thin solid strip (`.audioTopTint`) for iOS Safari to sample, and a tap on the slider track now seeks. Checked in the desktop browser only. Deployed to the `dev` alias as `073592f6.inkandwhiskers.pages.dev`; production unchanged. Awaiting the iPhone check.
- iPhone result: the strip kept the first colour until a dialog (Bookmarks) was closed. The player now opens and closes an invisible dialog (`.tintNudge`) once the cover colour is known, and again on leaving. Checked in the desktop browser only. Deployed to the `dev` alias; production unchanged. Owner confirmed on the iPhone that it works.

## 2027-01-02: player fixes released to production

Owner approved. `main` fast-forwarded from `8523ef8` to `6fc021a`; production deployment `fbe47b81-28eb-4607-8fe7-120737925eff`. Rollback target: `7c5d390a-621a-41f6-952f-4fc2a7938817`. Live files match the commit and the service worker registers in Chrome. `work/react-dev-deploy` holds no newer features: where it differs (apart from dev settings) it still has the web catalogue upload panel that `92e84e2` removed.

- Later the same day `dev` was rebuilt from the `6fc021a` code with dev `config.js` and `sw.js` (cache `ink-reader-react-dev-v9`), deployment `778f8f77`. Build future `dev` deploys from current code plus those two files, not from `work/react-dev-deploy`, which is older.

## 2027-01-02: bookshelf redesign (Claude Code, `claude/bookshelf-redesign`)

### State

- Branch pushed to GitHub, based on `916b2df`: `c58b7ce` is the redesign and `607c4c2` the top bar fix. Not merged. Production still runs `6fc021a` with the old design.
- Hosted dev runs the code of `607c4c2` with dev `config.js` and `sw.js` (cache `ink-reader-react-dev-v12`), deployment `4bb790a2`.
- No database migration and no change to `functions/` or `preview/config.js`.

### What changed

- Menu: Now, Library, Add, Journal, Circle. Profile and notifications are in the top bar; language is in Profile.
- Now: books being read on a shelf with a card for the chosen one, then Up next as spines. Shelves slide by swipe or mouse drag. The owner asked for no arrow buttons.
- Book page (`#Book=<id>`) replaces the details window.
- Library: arranged by status, shelf, series or genre, as covers, spines or a list. The old Bookshelves and Series links open it. "On this device" is reached from Library.
- Add book: one sheet for searching, importing a file and asking an admin.
- Journal: All mixes sessions, notes and progress by day, then quotes and reviews, which have no saved date. Progress history moved under Sessions.
- Circle: requests, recommendation cards and a shelf per friend. Discover readers is behind the search button. The member's own profile card was removed because Profile has it.
- Covers: more sources are searched, Spanish titles ask the Spanish Apple store first, and a book with no match gets a generated cloth cover with the emblem. Apple searches are spaced about three seconds apart, so a large library fills in slowly the first time.
- Statistics and Profile have the new colours and type but keep their old layout.

### Checks

- Build, `node --check` and `git diff --check` passed. Screens were checked in the desktop browser at 430, 320 and 1280 px, in English and Spanish, and in the light theme.
- Codex reviewed the book page, Library and Add book, and then Journal and Circle. Confirmed findings were fixed.
- On dev, Now, Library, Add book search, Journal and Circle opened with the signed-in test account. The owner confirmed the top bar fix on the iPhone.

### Open

1. Owner's iPhone test: keyboard in Add book, swiping back from a book, downloading a catalogue copy, and the audiobook player with the lock screen.
2. Friend requests, shelves and recommendations were only tested with made-up data, not between two accounts.
3. Fonts come from Google Fonts. The owner chose to keep this, so offline the app may fall back to Georgia and the system font. That fallback has not been checked with the new layout.
4. On a fresh load with the reader already open, browser Back leaves the site. Production does this too.
5. Open Library sometimes supplies a poor cover. *Villette* gets a scanned page.
6. Production release needs the owner's explicit approval.

### Deploying to dev

Copy `preview` and `functions` to a temporary folder. Replace `config.js` with the one served at `https://dev.inkandwhiskers.pages.dev/`. In the copied `sw.js`, change only the cache name to the next `ink-reader-react-dev-v` number. Check that no production project reference is left in the copy, deploy it to the `dev` branch, and confirm the live files did not change.

## 2027-01-02: bookshelf redesign released to production

- The owner tested dev on the iPhone and approved. `main` fast-forwarded from `6fc021a` to `fc9605e`; production deployment `8b3387d4-7a5b-4e3c-b75b-05c33e81eda6`. Rollback target: `fbe47b81-28eb-4607-8fe7-120737925eff`.
- No database, function or configuration change. Every live file matched the commit, and each screen opened signed out at 430 px. The owner confirmed that production works.
- Members on the old Garnet colour move to Forest once; other colour choices are kept.
- Open, and older than the redesign: offline use. `sw.js` matches exact URLs, but `index.html` loads `reader.css`, `shelf.css` and `react-views.js` with `?v=`, so they are never saved for offline. The Supabase script from jsDelivr is not saved either. Found by reading the code, not yet tested.

### Faster covers (on dev, not on production)

- `preview/book-covers.js`: covers were searched one at a time with a pause after each answer. Up to 16 Apple searches a minute now run together, and Apple goes first while it has room. Open Library takes the rest, starting one search a second. Each device keeps 600 matches instead of 200.
- A 20-book shelf with no saved matches took 24 s before and 3.7 s after, with 16 covers in the first 0.4 s (desktop browser, one run each). With Apple blocked, covers still came from Open Library.
- On a 45-book shelf the covers on screen came at once. After the first 16, the rest arrive at a little under one a second.

### Offline use and saved cover pictures (on dev, not on production)

- This replaces the offline problem described above. `preview/sw.js` (`ink-reader-react-v6`) ignores `?v=` tags, so they can stay in `index.html`. It also saves the Supabase script, fonts (`ink-fonts-v1`) and the latest 300 cover pictures (`ink-covers-v1`). App files use the saved copy after 4 s without an answer.
- `preview/cloud.js` keeps the last synced library in `iw-offline-library:<user>` and opens it when there is no connection, or after 6 s without an answer. Library changes are refused offline so an old copy cannot overwrite newer data. Reading progress waits on the device and is sent later. Signing out removes the saved library.
- Tested in headless Edge with a fake local server: offline reload, expired sign-in, no answer, full storage, reading an EPUB, reconnecting and signing out. The owner confirmed that dev works on their iPhone.
- The dev site needs its `sw.js` rebuilt from this version with its own cache name. Dev now uses `ink-reader-react-dev-v13`.

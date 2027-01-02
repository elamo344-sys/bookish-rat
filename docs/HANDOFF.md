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
- Not tested on a physical iPhone or Android phone. Not deployed to dev or production.

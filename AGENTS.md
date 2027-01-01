# Ink & Whiskers shared guide

Read this file and `docs/HANDOFF.md` before changing code. `docs/PROJECT_HISTORY.md` summarizes earlier decisions. Keep the handoff updated when a session changes behavior, decisions, or deployment state. This file is the shared source of truth for Codex and Claude Code. Do not put credentials in these files.

## Goal and product

Ink & Whiskers is a bilingual (English and Spanish) reading tracker and personal reader. Members manage a library, read local EPUB/PDF/TXT copies, listen to local audiobooks, track automatic reading sessions, use a Journal, and interact through Friends and book requests. Preserve the existing visual language while improving clarity and usability.

## Architecture and folders

- `preview/` is the Cloudflare Pages web app. `index.html` loads the browser scripts; `preview.js` coordinates the app and library views. `reader.js` handles local files and reading state; `reader-view.js` connects that state to React; `reader.jsx` renders the Reader and audiobook player; `reader.css` styles them.
- `preview/react-views.jsx` bundles the React views. `npm run build` writes the checked-in `preview/react-views.js`. Commit the bundle with source changes.
- `preview/book-covers.js` resolves saved, embedded, and matched covers. The audiobook backdrop samples the rendered cover in `reader.jsx`; a dark palette is used when browser image security prevents sampling.
- `preview/sessions.js` handles automatic session checkpoints. `preview/language.js` contains English and Spanish UI strings. Keep new UI text translated.
- `preview/config.js` selects the Supabase project for a deployment. Check its target before every deploy. Only public client keys belong in it.
- `supabase/migrations/` contains database migrations. `functions/` contains Pages functions. `scripts/` contains maintenance scripts.
- The separate desktop worker repository handles catalogue publishing and management; its local checkout is outside this web repo.

## Build and verification

Run `npm ci` and `npm run build` from the web repo root. There is no configured `test` or `lint` npm script. Use focused checks for touched browser scripts, such as `node --check preview/reader.js` and `node --check preview/reader-view.js`, plus `git diff --check`. Test user-facing changes in the hosted dev site before requesting a production release. Verify both English and Spanish strings when adding UI text.

## Collaboration workflow

- `main` is production. The shared in-progress audiobook work is on `collab/audiobook-player`, based on `main` commit `8523ef8`. Hosted dev has a separately deployed build of the audiobook work. Read `docs/HANDOFF.md` for exact status.
- Codex and Claude Code should use separate worktrees and task branches. Keep one owner per file when working in parallel, or agree on separate commits before integrating. Do not edit the same checkout simultaneously.
- Commit and push reviewable changes to a task branch. Integrate with `collab/audiobook-player` after reviewing the diff and building. Do not force-push shared branches.
- Update `docs/HANDOFF.md` at session end with what changed, test evidence, open issues, and the next owner. Read it at the next session start.
- Do not deploy to production or merge into `main` without explicit user approval. Do not delete the reserved dev test reader or its `Reader UI Test 2026` book. Use synthetic data for verification.
- Keep private credentials in local-only storage and never commit them or paste them into prompts or handoff files. Keep the in-app browser visible when the user requests it.

## Current focus

The audiobook player is being refined on dev: 10-second back skip, 30-second forward skip, chapter metadata navigation, cover-based dark gradient, and elapsed/total/remaining time display. The current middle format is `00:00:33/00:00:45`; left and right timers stay at the scrubber edges. These changes are not on production. See `docs/AUDIOBOOK_PLAYER.md` and `docs/HANDOFF.md`.

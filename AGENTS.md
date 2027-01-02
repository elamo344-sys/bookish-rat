# Ink & Whiskers shared guide

Read this file and `docs/HANDOFF.md` before changing code. `docs/PROJECT_HISTORY.md` summarizes earlier decisions. Keep the handoff updated when a session changes behavior, decisions, or deployment state. This file is the shared source of truth for Codex and Claude Code. Do not put credentials in these files.

## Goal and product

Ink & Whiskers is a bilingual (English and Spanish) reading tracker and personal reader. Members manage a library, read local EPUB/PDF/TXT copies, listen to local audiobooks, track automatic reading sessions, use a Journal, and interact through Circle (friends) and book requests. The visual language is a green bookshelf: covers and spines on wooden shelves, cream pages for reading and writing. Keep new work in that style. Design for the phone first.

## Architecture and folders

- `preview/` is the Cloudflare Pages web app. `index.html` loads the browser scripts; `preview.js` coordinates the app and library views. `reader.js` handles local files and reading state; `reader-view.js` connects that state to React; `reader.jsx` renders the Reader and audiobook player; `reader.css` styles them.
- `preview/react-views.jsx` bundles the React views. `npm run build` writes the checked-in `preview/react-views.js`. Commit the bundle with source changes.
- Screens: `dashboard.jsx` has Now and Statistics, `library.jsx` has Library and the shared `Cover`, `Spine` and `Icon`, `organize.jsx` has Journal, `circle.jsx` has Circle, `account.jsx` has Profile and sign-in, `book-page.jsx` has the book page, and `add-book.jsx` has the Add book sheet.
- `preview/shelf.css` holds the bookshelf design. It loads after `style.css` and `reader.css` and overrides them, so put new design rules there. It loads Nunito Sans and Young Serif from Google Fonts.
- Route names did not change with the menu: Now is `Home`, Circle is `Friends`, and `Reader` is the "On this device" screen. The book page is `#Book=<id>`. The Add sheet and the pages inside Circle are steps in `history.state` (`adding`, `circle`), so Back closes them.
- `preview/book-covers.js` resolves saved, embedded, and matched covers. The audiobook backdrop samples the rendered cover in `reader.jsx`; a dark palette is used when browser image security prevents sampling.
- `preview/sessions.js` handles automatic session checkpoints. `preview/language.js` contains English and Spanish UI strings. Keep new UI text translated.
- `preview/config.js` selects the Supabase project for a deployment. Check its target before every deploy. Only public client keys belong in it.
- `supabase/migrations/` contains database migrations. `functions/` contains Pages functions. `scripts/` contains maintenance scripts.
- The separate desktop worker repository handles catalogue publishing and management; its local checkout is outside this web repo.

## Build and verification

Run `npm ci` and `npm run build` from the web repo root. There is no configured `test` or `lint` npm script. Use focused checks for touched browser scripts, such as `node --check preview/reader.js` and `node --check preview/reader-view.js`, plus `git diff --check`. When a stylesheet or the bundle changes, raise its `?v=` value in `preview/index.html`. Test user-facing changes in the hosted dev site before requesting a production release. Verify both English and Spanish strings when adding UI text.

## Collaboration workflow

- `main` is production: a push to it deploys the live site. The redesign is on `claude/bookshelf-redesign`, and hosted dev runs a build of it. Read `docs/HANDOFF.md` for exact status.
- Codex and Claude Code should use separate worktrees and task branches. Keep one owner per file when working in parallel, or agree on separate commits before integrating. Do not edit the same checkout simultaneously.
- Commit and push reviewable changes to a task branch. Review the diff and build before integrating. Do not force-push shared branches.
- Update `docs/HANDOFF.md` at session end with what changed, test evidence, open issues, and the next owner. Read it at the next session start.
- Do not deploy to production or merge into `main` without explicit user approval. Do not delete the reserved dev test reader or its `Reader UI Test 2026` book. Use synthetic data for verification.
- Keep private credentials in local-only storage and never commit them or paste them into prompts or handoff files. Keep the in-app browser visible when the user requests it.

## Current focus

The bookshelf redesign is on dev and waiting for the owner's iPhone test. It is not on production. The audiobook player is on production; see `docs/AUDIOBOOK_PLAYER.md`. Open items are in the latest `docs/HANDOFF.md` entry.

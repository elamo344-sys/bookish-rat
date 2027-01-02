# Project history and decisions

This is a non-secret summary of decisions made before the Codex and Claude Code collaboration. Read `AGENTS.md` and `docs/HANDOFF.md` for current instructions and status. Older details here are context, not a request to repeat completed work.

## Product and UI

- The Reader tab was remodeled to give current books and local copies clearer hierarchy. Members can choose what to read from Reader and request missing books from admins there. The existing Ink & Whiskers visual language was retained.
- The Friends UI was rebuilt around profile customization and image avatars. Profile photos are stored in a private `profile-avatars` bucket, restricted to 1 MB WebP images. The additive migration is `202612310005_profile_avatars.sql`.
- The book details popup was shortened. Complete details moved inside Edit. Delete book became a small filled red button at the bottom right.
- Automatic reading sessions were introduced before removing manual sessions. The reader logs periodic checkpoints while open and a final checkpoint on close. Audiobook sessions count active playback, excluding paused time. Manual sessions remain available during this trial.
- The Journal gained a Sessions overview showing total reading time per book and its sessions. A seven-day view was deferred until requested.
- The audiobook player redesign reached production on 2027-01-02. See `docs/AUDIOBOOK_PLAYER.md` for the accepted controls, chapter behavior, cover palette, and timer format.
- The bookshelf redesign followed a list of every tab and feature that looked for repeats. The owner picked the bookshelf sketch, in green. Repeated screens were merged: Bookshelves and Series into Library, Discover into Add book, and the details window into a book page.

## Production and dev history

- The Reader, Friends, and cross-tab UI release reached production at `b9e2b1e`.
- Automatic sessions and Journal overview reached production at `8523ef8`. Migration `202612310006_automatic_reading_sessions.sql` was applied in both Supabase projects. Dev verification covered text and audiobook periodic/final checkpoints and paused time exclusion.
- The newer audiobook player changes were deployed directly to hosted dev. They were collected in `collab/audiobook-player` and reached production in `6fc021a`.
- The hosted dev Supabase project is `inkandwhiskers-dev`; the production Supabase project is `TheBookishRat`. Both use separate private catalogue R2 buckets. Always check `preview/config.js` before deployment.

## Desktop catalogue worker

- The desktop worker's Catalogue view sits between Import Files and Ebooks. It lists published editions with format and language details. Unknown language can be set to English or Spanish. Rename changes catalogue titles; Delete from catalogue unpublishes editions while retaining R2 files and database records. Load and edit operations show progress.
- Direct Publish uses recognized language metadata and offers a language choice when unknown. It also checks file authorization and checksums.
- Desktop `dev` was at `9ea1ca3` and `main` at `8b32dcc` at the last handoff. The restarted installed production worker ran changes through `9ea1ca3`; GitHub pushes alone did not redeploy the installed worker.
- Dev checks covered rename, batch removal, cancellation, and stale-selection protection using disposable editions. Production checks used synthetic rows in a rolled-back transaction. Existing catalogue records were unchanged by verification.
- Desktop rollback procedures and backups are in the workspace-local `Ink-and-Whiskers-Production-Preflight.md` and root handoff. Do not copy private backup details or credentials into this repo.

## Backlog

- EPUB bookmarks for individual words and sentences, after reviewing existing bookmarks and saved passages.
- Better mapping of EPUB and PDF positions to logged pages.
- Revisit a mobile app after the React web app work.

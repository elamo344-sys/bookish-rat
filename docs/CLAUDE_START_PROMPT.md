# Prompt to paste into Claude Code

Open the prepared `work/react-claude` worktree on branch `claude/mobile-timers`. Its baseline is `collab/audiobook-player`. Read `AGENTS.md`, `CLAUDE.md`, `docs/HANDOFF.md`, `docs/PROJECT_HISTORY.md`, and `docs/AUDIOBOOK_PLAYER.md` before editing. The repo is shared with Codex, so do not edit `work/react-dev-deploy` or `work/react-collab`. Do not include credentials in files, commits, or chat.

First task: review the audiobook player's narrow mobile layout using a realistic multi-hour duration. Focus on the three timers beneath the scrubber, especially keeping elapsed at the left edge, remaining at the right edge, and `hh:mm:ss/hh:mm:ss` centered without overlap. Make a focused fix if needed, build with `npm ci` and `npm run build`, and report the changed files and checks. Update `docs/HANDOFF.md` with findings. Do not deploy or merge into `main`; Codex will coordinate integration and dev testing.

When done, commit and push `claude/mobile-timers` and send Codex the commit hash. Do not edit Codex's checkout at the same time.

# Prompt to paste into Claude Code

Open the `bookish-rat` web repository on branch `collab/audiobook-player` in your own worktree. Read `AGENTS.md`, `CLAUDE.md`, `docs/HANDOFF.md`, and `docs/AUDIOBOOK_PLAYER.md` before editing. The repo is shared with Codex, so use a separate task branch and do not edit `work/react-dev-deploy` or another agent's checkout. Do not include credentials in files, commits, or chat.

First task: review the audiobook player's narrow mobile layout using a realistic multi-hour duration. Focus on the three timers beneath the scrubber, especially keeping elapsed at the left edge, remaining at the right edge, and `hh:mm:ss/hh:mm:ss` centered without overlap. Make a focused fix if needed, build with `npm ci` and `npm run build`, and report the changed files and checks. Update `docs/HANDOFF.md` with findings. Do not deploy or merge into `main`; Codex will coordinate integration and dev testing.

If the Claude Code CLI is launched from the repository root, ask it to create its own worktree or point it at a separate checkout. It should not work inside Codex's `work/react-collab` checkout at the same time.

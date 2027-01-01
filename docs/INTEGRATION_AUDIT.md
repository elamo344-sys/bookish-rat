# Audiobook branch integration audit

## 2027-01-01 — Codex check

The shared branch was made from production `main` (`8523ef8`) and the audiobook player files were copied from the tested hosted-dev checkout. The following source files match that checkout byte for byte: `package.json`, `package-lock.json`, `preview/reader.jsx`, `preview/reader.js`, `preview/reader-view.js`, `preview/reader.css`, `preview/language.js`, `preview/index.html`, and the synthetic cover SVG.

`preview/sw.js` differs intentionally: the collaboration branch uses the next production cache name and includes `config.js` in the cache list. The hosted-dev checkout uses a dev cache name and omits that file. `preview/react-views.js` is generated from the collaboration branch's React source, which is based on newer production code, so it is not expected to match the older dev checkout byte for byte.

Other dirty dev-checkout files were reviewed for added audiobook, chapter, session, reader, or cover code. The only matches outside the copied files were unrelated file-sharing permission notices in `preview/preview.js`. No additional audiobook dependency was identified.

`npm ci`, `npm run build`, `node --check preview/reader.js`, `node --check preview/reader-view.js`, and `git diff --check` passed on the collaboration baseline. Hosted dev browser behavior was verified separately as recorded in `docs/AUDIOBOOK_PLAYER.md`.

Before a future dev deployment from this branch, replace the production-targeted `preview/config.js` through the local dev deployment workflow and inspect the target. Before a production release, review the final diff from `main`, test with a multi-hour file at narrow mobile width, and obtain explicit user approval.

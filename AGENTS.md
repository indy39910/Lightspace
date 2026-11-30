# AGENTS.md

This repo's agent instructions live in **[CLAUDE.md](CLAUDE.md)**. They apply to every coding agent (Sol, Astra, Codex, Claude). Read it first, including the hard rules: read-only API, sanitising, the takeover method, Singapore time, and no invented data.

Then:
1. Pick a task from **[docs/HANDOFF.md](docs/HANDOFF.md)**. Each task lists files, data sources, the wireframe board, and acceptance criteria.
2. Match the wireframe in **`private/design/`**. `private/design/README.md` maps each task to its screenshot and source file and explains how to read `.dc.html`. Use the existing tokens and components in `src/ui.js`.
3. Run `npm test` and `npm run smoke`, then `npm run build`.
4. Report back with: what changed (files), test results, anything you couldn't match in the wireframe, and any decision you made. Add that decision to `docs/PROJECT_MEMORY.md`.

Don't call any Brightspace endpoint that changes data. If a task seems to need one, stop and ask.

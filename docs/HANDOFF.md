# Handoff — Lightspace

**Status (v1.0.0, December 2026):** T0–T16 and the Outlook shortcut are done. `docs/PROJECT_MEMORY.md` has the history, and `docs/release-notes/` has what users were told. There are no open tasks here.

## How agents work on this repo
1. **Clone `indy39910/lightspace`** and work there. Don't work from an older local copy; old copies can contain real student data.
2. **Branch** `codex/<task>`, and push only that branch. Don't push to `main` and don't create tags or releases. Indy reviews and merges, then publishes the release.
3. **Before handing back:** run `npm run ci` and commit `dist/`. CI fails if `dist/` doesn't match the source. Change the version with `npm version X.Y.Z --no-git-tag-version` (it lives only in `package.json`). Add one dated line to `docs/PROJECT_MEMORY.md`.
4. **Public repo:**
   - No real course IDs, codes, names or announcement text.
   - Fixtures use made-up values: courses 2001xx, codes `AB1C5x`, user "Alex".
   - README images come from `npm run screenshots`. Don't add others.
5. **Report back:** files changed, test results, what you verified and what you couldn't.

## Releasing
1. Merge to `main` first. A tag made before the merge points at the old commit, and the Release workflow then fails its version check.
2. Tag that commit `vX.Y.Z` (with the `v`). The workflow tests, builds, uses `docs/release-notes/vX.Y.Z.md`, and attaches the two files Tampermonkey needs.

## Known gaps (don't start these without asking)
- **NYP printer booking** (`codex/nyp-beta`): left out of 1.0. It drives a booking form, which conflicts with rule 1 (read-only) and with what the README promises. It needs a decision on scope before it can merge.
- Discussions (read-only list).
- "Update my folder" across a whole semester.
- "New" markers for grade comments.
- An MCP or AI-assistant bridge: discussed (local stdio server reading a snapshot file), not scheduled.
- UI style overhaul: on hold. 1.0 polishes the current look.

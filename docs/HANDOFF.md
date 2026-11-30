# Handoff — Lightspace

**Status (v0.4.0, 1 Dec 2026):**
- T0–T12 are done and released (`docs/PROJECT_MEMORY.md` has the history).
- v0.3.2 polished the 0.3.1 re-grade.
- v0.4.0 renamed Satchel → Lightspace.

The sidebar currently uses a placeholder sun icon.

## How agents work on this repo
1. **Clone `indy39910/lightspace`** and work there. Don't work from an older local copy; old copies can contain real student data.
2. **Branch** `codex/<task>`, and push only that branch. Don't push to `main` and don't create tags or releases. Indy reviews and merges, then publishes the release.
3. **Before handing back:** run `npm test`, `npm run smoke` and `npm run build`. All must pass. Bump `version` in `build.js` **and** `package.json`. Add one dated line to `docs/PROJECT_MEMORY.md`.
4. **Public repo:**
   - No real course IDs, codes, names or announcement text.
   - Fixtures use made-up values: courses 2001xx, codes `AB1C5x`, user "Alex".
   - Don't commit PNG screenshots. The README images are regenerated at review time.
5. **Report back:** files changed, test results, what you verified and what you couldn't.

---

## T13 — Logo and brand mark
Lightspace is a parody of Brightspace. The logo is a **desk lamp that forms the letter L**, followed by "ightspace". The lamp-L also works alone as the small icon.

**Concept sketches by Indy:** `docs/brand/sketches/lamp-upright.png` (chosen direction) and `docs/brand/sketches/lamp-leaning.png` (reference for personality only).

### The mark (lamp-L)
- **Read as an L first, a lamp second.**
  - The stem is near-vertical.
  - The base is long and flat on the baseline, with the small upturned toe from the sketch.
  - The cone shade sits at the top of the stem, like the top of a capital L, and its open end faces **down and to the right**, toward the letters, as if lighting the word.
- **Geometry:**
  - The stem height equals the cap height of the wordmark font.
  - The stem and base stroke width equals the stem width of the wordmark letters.
  - The base length is about that of a capital L in the same font.
  - The shade may rise slightly above cap height, like an ascender.
- **Simplify for small sizes:**
  - Keep the hinge and shade as simple shapes.
  - Make the inner bulb curve optional, and drop it in the small icon.
  - The mark must stay recognisable at **16px**.
- **Not a character.** It's a generic lamp used as a letter: no face, no bounce, no head-tilt pose. Avoid any resemblance to Pixar's lamp.

### The wordmark
- "ightspace" set in **Inter Display SemiBold** (OFL licence), lower case, tight but normal tracking. The lamp-L replaces the capital L.
- In the committed SVGs, **convert the text to outlines**, so nothing depends on installed fonts. The app must never load web fonts (CLAUDE.md rule 7).
- Use the colours in `docs/DESIGN.md`:
  - The mark in `--acc` `#0F766E`, the letters in `--ink` `#16181D`.
  - An optional glow inside the shade in `--warn-soft` `#FDEFD9`.
  - A one-colour version uses `currentColor`.

### Deliverables, in `docs/brand/`
| File | What |
|---|---|
| `lightspace-mark.svg` | Lamp-L alone, square `viewBox`, colour |
| `lightspace-mark-mono.svg` | Same, `currentColor`, no glow |
| `lightspace-wordmark.svg` | Lamp-L + "ightspace", colour, text outlined |
| `lightspace-wordmark-mono.svg` | Same, `currentColor` |
| `lightspace-wordmark-dark.svg` | For dark backgrounds: letters `#F6F5F1`, mark a lighter teal that passes 3:1 on `#16181D` |
| `preview.html` | Every file above at 16, 24, 32, 64 and 256px, on light and dark backgrounds, plus the wordmark next to the app's sidebar |
| `README.md` | Short usage notes: clear space (at least the shade's width on all sides), minimum sizes (mark 16px, wordmark 80px wide), don'ts |

Also explore **two alternatives** (for example a monoline outline closer to the sketch, and a solid filled version) in `preview.html`. Implement the one you recommend, and say why in your report.

### Use it in the app
- **Sidebar brand** (`src/ui.js`, `sidebar()`):
  - Replace the sun icon and "Lightspace" text with the wordmark, as inline SVG (white-on-teal badge or teal mark, whichever reads better at 28px tall).
  - Give it `role="img"` and `aria-label="Lightspace"`.
- **Launcher button** ("Open Lightspace", `src/main.js`): add the mono mark before the text.
- **Userscript header:** add `@icon` with the mark as a `data:image/svg+xml;base64,…` URI, generated in `build.js` from `docs/brand/lightspace-mark.svg`. If Tampermonkey doesn't show SVG data URIs, fall back to `@icon https://raw.githubusercontent.com/indy39910/lightspace/main/docs/brand/lightspace-mark.svg`, and say which you used.
- **README:** replace the `# Lightspace` heading with the wordmark image (light and dark via `<picture>` and `prefers-color-scheme`). Keep a text heading for accessibility.

### Accept
- All SVGs are valid, use no `<text>` elements, and have no external references.
- `preview.html` opens offline.
- The mark is clearly an L at 16px in `preview.html`.
- The sidebar wordmark is at least 40px wide and stays crisp. Smoke tests pass, and the brand keeps its accessible name "Lightspace".
- `@icon` is present in `dist/lightspace.meta.js`.
- Version **0.4.1**, plus a `PROJECT_MEMORY.md` line.
- Pushed to branch `codex/logo` only.

---

## Known gaps (don't start these without asking)
- Discussions (read-only list).
- "Update my folder" across a whole semester.
- Weekday-only dates in announcements ("this Friday").
- An MCP or AI-assistant bridge: discussed (local stdio server reading a snapshot file), not scheduled.

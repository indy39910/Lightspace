# Handoff — Lightspace

**Status (v0.4.0, 1 Dec 2026):**
- T0–T12 are done and released (`docs/PROJECT_MEMORY.md` has the history).
- v0.3.2 polished the 0.3.1 re-grade.
- v0.4.0 renamed Satchel → Lightspace.

The sidebar currently uses a placeholder sun icon.

## How agents work on this repo
1. **Clone `indy39910/lightspace`** and work there. Don't work from an older local copy; old copies can contain real student data.
2. **Branch** `codex/<task>`, and push only that branch, unless the task says otherwise (T13 is delivered as a local folder). Don't push to `main` and don't create tags or releases. Indy reviews and merges, then publishes the release.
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

### How to deliver (no branch for this task)
- **Design files only.** Don't change `src/`, `build.js`, the README or anything else in the repo. Claude wires the logo into the app afterwards.
- Write everything into **one local folder** named `lightspace-brand/`, with the files from the table above (`preview.html` and `README.md` included). Tell Indy where the folder is. Indy copies it to `docs/brand/` in the main project folder.
- Don't push to GitHub, and don't create branches, tags or releases. PNGs are fine inside this folder if `preview.html` needs them, but SVG is preferred.

### Accept
- All SVGs are valid, use no `<text>` elements, and have no external references. `preview.html` opens offline.
- The mark is clearly an L at 16px in `preview.html`, and the wordmark is crisp at 28px tall (sidebar size).
- The report says which variant you recommend and why, and how the geometry was set (cap height, stroke width).

---

## Known gaps (don't start these without asking)
- Discussions (read-only list).
- "Update my folder" across a whole semester.
- "New" markers for grade comments.
- An MCP or AI-assistant bridge: discussed (local stdio server reading a snapshot file), not scheduled.
- UI style overhaul.
